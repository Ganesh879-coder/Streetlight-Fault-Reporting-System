import { pool } from '../../../database/pool.js';
import {
  DuplicateFinding,
  FaultCategory,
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
  streetlightId?: string | null;
  category?: FaultCategory;
}

export class DuplicateService {
  async evaluateDuplicates(
    params: DuplicateCheckParams,
    overrideConfig?: AiConfig
  ): Promise<DuplicateFinding> {
    const config = overrideConfig || getAiConfig();
    const { reportId, sha256Hash, phash, latitude, longitude, streetlightId, category } = params;

    let exactMatchFound = false;
    let exactMatchReportId: string | null = null;
    let exactMatchReportCode: string | null = null;
    const perceptualMatches: PerceptualMatchCandidate[] = [];
    const assessmentReasons: string[] = [];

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
      assessmentReasons.push(`Identical SHA-256 photograph previously submitted in #${match.report_code}.`);
    }

    // 2. Check Same Registered Streetlight Asset Context (differentiate image reuse vs repeated fault)
    let matchingAssetPoleNumber: string | null = null;
    let sameAssetActiveCount = 0;
    const sameAssetRecentReportIds: string[] = [];

    if (streetlightId) {
      const poleRes = await pool.query('SELECT pole_number FROM streetlights WHERE id = $1', [streetlightId]);
      matchingAssetPoleNumber = poleRes.rows[0]?.pole_number || null;

      const assetReportsRes = await pool.query(
        `SELECT id, report_code, category, status, created_at
         FROM reports
         WHERE streetlight_id = $1
           AND id != $2
           AND created_at >= NOW() - INTERVAL '90 days'
         ORDER BY created_at DESC
         LIMIT 20`,
        [streetlightId, reportId]
      );

      for (const r of assetReportsRes.rows) {
        sameAssetRecentReportIds.push(r.id);
        if (!['RESOLVED', 'REJECTED', 'DUPLICATE'].includes(r.status)) {
          sameAssetActiveCount++;
        }
      }

      if (sameAssetActiveCount > 0) {
        assessmentReasons.push(
          `Pole ${matchingAssetPoleNumber || 'linked asset'} already has ${sameAssetActiveCount} active open complaint(s).`
        );
      } else if (sameAssetRecentReportIds.length > 0) {
        assessmentReasons.push(
          `Pole ${matchingAssetPoleNumber || 'linked asset'} had ${sameAssetRecentReportIds.length} historical complaint(s) within 90 days.`
        );
      }
    }

    // 3. Query spatial candidate reports within configurable radius (default 250m)
    const radiusMeters = config.duplicateRadiusMeters;
    const radiusKm = radiusMeters / 1000;
    let candidateReports: any[] = [];

    if (latitude !== null && longitude !== null) {
      const latDelta = radiusKm / 111;
      const lngDelta = radiusKm / (111 * Math.cos((latitude * Math.PI) / 180));

      const spatialQuery = `
        SELECT
          r.id,
          r.report_code,
          r.category,
          r.status,
          r.streetlight_id,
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
      const recentQuery = `
        SELECT
          r.id,
          r.report_code,
          r.category,
          r.status,
          r.streetlight_id,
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

    // 4. Evaluate perceptual hash similarity against candidates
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

      if (cand.sha256_hash === sha256Hash) {
        reasons.push('Identical SHA-256 binary hash (image reused).');
      }

      if (dist <= config.duplicatePhashThreshold) {
        reasons.push(
          `High visual similarity (${similarity}% match, Hamming distance: ${dist} bits).`
        );
      }

      if (geoDistanceMeters !== null && geoDistanceMeters <= radiusMeters) {
        reasons.push(`Located within ${geoDistanceMeters}m of existing report #${cand.report_code}.`);
      }

      if (streetlightId && cand.streetlight_id === streetlightId) {
        reasons.push(
          cand.status === 'RESOLVED'
            ? `Same pole as previously resolved report #${cand.report_code} (possible recurring fault).`
            : `Same pole as report #${cand.report_code} (${cand.status}).`
        );
      }

      if (category && cand.category === category && (dist <= config.duplicatePhashThreshold || cand.sha256_hash === sha256Hash)) {
        reasons.push(`Matching fault category (${category}).`);
      }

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

    perceptualMatches.sort((a, b) => b.similarityPercentage - a.similarityPercentage);

    // Distinguish reused photo from repeated fault on same pole with fresh distinct image
    const likelyRepeatedFaultNotDuplicate =
      !exactMatchFound &&
      perceptualMatches.length === 0 &&
      sameAssetRecentReportIds.length > 0;

    if (likelyRepeatedFaultNotDuplicate) {
      assessmentReasons.push(
        'Fresh distinct photograph detected on a previously reported pole; likely repeated or ongoing fault rather than image reuse.'
      );
    }

    const evaluationState =
      exactMatchFound || perceptualMatches.length > 0 || sameAssetRecentReportIds.length > 0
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
      matchingAssetPoleNumber,
      sameAssetActiveCount,
      sameAssetRecentReportIds,
      likelyRepeatedFaultNotDuplicate,
      assessmentReasons,
    };
  }
}

export const duplicateService = new DuplicateService();
