import { pool } from '../../../database/pool.js';
import {
  DuplicateFinding,
  PerceptualMatchCandidate,
  calculateDistanceKm,
} from '@streetlight-care/shared';
import {
  calculateHammingDistance,
  hammingDistanceToSimilarityPercentage,
} from './perceptualHash.js';
import { AiConfig, getAiConfig } from '../aiConfig.js';

export interface DuplicateCheckParams {
  reportId: string;
  sha256Hash: string;
  phash: string;
  latitude: number | null;
  longitude: number | null;
}

export class DuplicateService {
  async evaluateDuplicates(
    params: DuplicateCheckParams,
    overrideConfig?: AiConfig
  ): Promise<DuplicateFinding> {
    const config = overrideConfig || getAiConfig();
    const { reportId, sha256Hash, phash, latitude, longitude } = params;

    let exactMatchFound = false;
    let exactMatchReportId: string | null = null;
    let exactMatchReportCode: string | null = null;
    const perceptualMatches: PerceptualMatchCandidate[] = [];

    // 1. Check for Exact SHA-256 Duplicate (byte-level duplicate upload)
    const exactQuery = `
      SELECT r.id, r.report_code, r.created_at, e.sha256_hash
      FROM reports r
      JOIN evidence_uploads e ON r.evidence_id = e.id
      WHERE e.sha256_hash = $1
        AND r.id != $2
      ORDER BY r.created_at ASC
      LIMIT 1;
    `;
    const exactRes = await pool.query(exactQuery, [sha256Hash, reportId]);

    if (exactRes.rows.length > 0) {
      const match = exactRes.rows[0];
      exactMatchFound = true;
      exactMatchReportId = match.id;
      exactMatchReportCode = match.report_code;
    }

    // 2. Query spatial candidate reports within configurable radius (default 250m)
    // Using bounding box pre-filter for database efficiency, then Haversine verification
    const radiusMeters = config.duplicateRadiusMeters;
    const radiusKm = radiusMeters / 1000;

    let candidateReports: any[] = [];

    if (latitude !== null && longitude !== null) {
      // 1 degree latitude ~ 111 km. Compute bounding box:
      const latDelta = radiusKm / 111;
      const lngDelta = radiusKm / (111 * Math.cos((latitude * Math.PI) / 180));

      const spatialQuery = `
        SELECT 
          r.id, 
          r.report_code, 
          r.latitude, 
          r.longitude, 
          r.created_at,
          e.sha256_hash,
          e.phash
        FROM reports r
        JOIN evidence_uploads e ON r.evidence_id = e.id
        WHERE r.id != $1
          AND r.latitude BETWEEN $2 AND $3
          AND r.longitude BETWEEN $4 AND $5
          AND e.phash IS NOT NULL
        ORDER BY r.created_at DESC
        LIMIT 30;
      `;

      const spatialRes = await pool.query(spatialQuery, [
        reportId,
        latitude - latDelta,
        latitude + latDelta,
        longitude - lngDelta,
        longitude + lngDelta,
      ]);
      candidateReports = spatialRes.rows;
    } else {
      // Fallback: If no GPS coordinates, check recent reports for perceptual hash matches only
      const recentQuery = `
        SELECT 
          r.id, 
          r.report_code, 
          r.latitude, 
          r.longitude, 
          r.created_at,
          e.sha256_hash,
          e.phash
        FROM reports r
        JOIN evidence_uploads e ON r.evidence_id = e.id
        WHERE r.id != $1
          AND e.phash IS NOT NULL
        ORDER BY r.created_at DESC
        LIMIT 20;
      `;
      const recentRes = await pool.query(recentQuery, [reportId]);
      candidateReports = recentRes.rows;
    }

    // 3. Evaluate perceptual hash similarity against candidates
    for (const cand of candidateReports) {
      if (!cand.phash) continue;

      const dist = calculateHammingDistance(phash, cand.phash);
      const similarity = hammingDistanceToSimilarityPercentage(dist);

      let geoDistanceMeters: number | null = null;
      if (
        latitude !== null &&
        longitude !== null &&
        cand.latitude !== null &&
        cand.longitude !== null
      ) {
        const km = calculateDistanceKm(latitude, longitude, cand.latitude, cand.longitude);
        geoDistanceMeters = Math.round(km * 1000);
      }

      const reasons: string[] = [];

      // Check if candidate matches exact SHA-256
      if (cand.sha256_hash === sha256Hash) {
        reasons.push('Identical SHA-256 binary hash.');
      }

      // Check perceptual hash threshold
      if (dist <= config.duplicatePhashThreshold) {
        reasons.push(
          `High visual similarity (${similarity}% match, Hamming distance: ${dist} bits).`
        );
      }

      // Geographic proximity reason
      if (geoDistanceMeters !== null && geoDistanceMeters <= radiusMeters) {
        reasons.push(`Located within ${geoDistanceMeters}m of existing report.`);
      }

      // If either visual similarity is high OR exact hash matched, add to candidate list
      if (dist <= config.duplicatePhashThreshold || cand.sha256_hash === sha256Hash) {
        perceptualMatches.push({
          reportId: cand.id,
          reportCode: cand.report_code,
          phashDistance: dist,
          similarityPercentage: similarity,
          geographicDistanceMeters: geoDistanceMeters,
          reasons,
        });
      }
    }

    // Sort matches by highest similarity first
    perceptualMatches.sort((a, b) => b.similarityPercentage - a.similarityPercentage);

    const evaluationState =
      exactMatchFound || perceptualMatches.length > 0
        ? 'EVALUATED'
        : candidateReports.length === 0
        ? 'NO_CANDIDATES'
        : 'EVALUATED';

    return {
      exactMatchFound,
      exactMatchReportId,
      exactMatchReportCode,
      perceptualMatches,
      evaluationState,
    };
  }
}

export const duplicateService = new DuplicateService();
