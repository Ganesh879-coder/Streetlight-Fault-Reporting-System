import fs from 'fs';
import path from 'path';
import { pool } from '../../database/pool.js';
import {
  AiAnalysis,
  AiReviewState,
  RiskLevel,
  ReportStatus,
  isAllowedStatusTransition,
} from '@streetlight-care/shared';
import { visionService } from './detection/visionService.js';
import { duplicateService } from './duplicates/duplicateService.js';
import { computePerceptualHash } from './duplicates/perceptualHash.js';
import { authenticityService } from './authenticity/authenticityService.js';
import { config } from '../../config/index.js';
import { AiConfig } from './aiConfig.js';

export class AiPipelineService {
  async processReport(
    reportId: string,
    jobId?: string,
    overrideConfig?: AiConfig
  ): Promise<AiAnalysis> {
    const client = await pool.connect();
    try {
      // 1. Fetch Report and Evidence Metadata
      const reportRes = await client.query(
        `
        SELECT 
          r.id, r.report_code, r.category, r.description, r.status,
          r.latitude, r.longitude, r.gps_accuracy_meters,
          e.id as evidence_id, e.storage_path, e.mime_type, e.file_size_bytes,
          e.sha256_hash, e.phash, e.client_captured_at, e.server_received_at
        FROM reports r
        JOIN evidence_uploads e ON r.evidence_id = e.id
        WHERE r.id = $1;
        `,
        [reportId]
      );

      if (reportRes.rows.length === 0) {
        throw new Error(`Report ${reportId} not found or missing evidence.`);
      }

      const report = reportRes.rows[0];

      // 2. Read Private Evidence Image Bytes
      const storageFilename = path.basename(report.storage_path);
      const filePath = path.resolve(config.storage.dir, storageFilename);
      if (!fs.existsSync(filePath)) {
        throw new Error(`Private storage file not found at ${storageFilename}`);
      }

      const imageBuffer = fs.readFileSync(filePath);

      // 3. Compute Perceptual Hash (dHash) if not yet computed
      let phash = report.phash;
      if (!phash) {
        phash = await computePerceptualHash(imageBuffer, report.mime_type);
        await client.query(
          `UPDATE evidence_uploads SET phash = $1 WHERE id = $2;`,
          [phash, report.evidence_id]
        );
        await client.query(
          `UPDATE images SET phash = $1 WHERE report_id = $2;`,
          [phash, report.id]
        );
      }

      // 4. Run Visual Fault Analysis
      const visualFindings = await visionService.analyzeStreetlight(
        imageBuffer,
        report.mime_type,
        {
          category: report.category,
          description: report.description,
          reportCode: report.report_code,
        },
        overrideConfig
      );

      // 5. Run Duplicate Detection (Exact SHA-256 + Spatial Perceptual Clustering)
      const duplicateFindings = await duplicateService.evaluateDuplicates(
        {
          reportId: report.id,
          sha256Hash: report.sha256_hash,
          phash,
          latitude: report.latitude ? parseFloat(report.latitude) : null,
          longitude: report.longitude ? parseFloat(report.longitude) : null,
        },
        overrideConfig
      );

      const highestSim = duplicateFindings.perceptualMatches[0]?.similarityPercentage || 0;
      let duplicateRisk = RiskLevel.LOW;
      if (duplicateFindings.exactMatchFound || highestSim >= 95) {
        duplicateRisk = RiskLevel.HIGH;
      } else if (highestSim >= 85) {
        duplicateRisk = RiskLevel.MEDIUM;
      }

      // 6. Run Multi-Signal Authenticity Assessment
      const authenticityResult = await authenticityService.assessAuthenticity(
        imageBuffer,
        report.mime_type,
        {
          reportId: report.id,
          sha256Hash: report.sha256_hash,
          exactDuplicateFound: duplicateFindings.exactMatchFound,
          perceptualMatchesCount: duplicateFindings.perceptualMatches.length,
          highestPerceptualSimilarity: highestSim,
          latitude: report.latitude ? parseFloat(report.latitude) : null,
          longitude: report.longitude ? parseFloat(report.longitude) : null,
          gpsAccuracyMeters: report.gps_accuracy_meters ? parseFloat(report.gps_accuracy_meters) : null,
          clientCapturedAt: report.client_captured_at,
          serverReceivedAt: report.server_received_at,
          mimeType: report.mime_type,
          fileSizeBytes: parseInt(report.file_size_bytes, 10),
          metadata: undefined,
        },
        overrideConfig
      );

      // Severity score computation
      let severityScore = 0.2;
      if (visualFindings.visualSeverity === 'HIGH') severityScore = 0.9;
      else if (visualFindings.visualSeverity === 'MEDIUM') severityScore = 0.6;
      else if (visualFindings.visualSeverity === 'LOW') severityScore = 0.3;

      const faultCategory = visualFindings.visibleCategories[0] || report.category;
      const faultConfidence = visualFindings.confidence ?? 0.85;

      // 7. Upsert Analysis Record into ai_analysis
      const upsertQuery = `
        INSERT INTO ai_analysis (
          report_id, job_id, streetlight_detected, fault_category, fault_confidence,
          severity_score, duplicate_risk, duplicate_of_report_id,
          authenticity_risk, authenticity_score, authenticity_signals,
          visual_findings, authenticity_findings, duplicate_findings,
          composite_risk_score, composite_risk_level,
          summary_resident, technical_notes_admin, review_state, updated_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, NOW()
        )
        ON CONFLICT (report_id) DO UPDATE SET
          job_id = EXCLUDED.job_id,
          streetlight_detected = EXCLUDED.streetlight_detected,
          fault_category = EXCLUDED.fault_category,
          fault_confidence = EXCLUDED.fault_confidence,
          severity_score = EXCLUDED.severity_score,
          duplicate_risk = EXCLUDED.duplicate_risk,
          duplicate_of_report_id = EXCLUDED.duplicate_of_report_id,
          authenticity_risk = EXCLUDED.authenticity_risk,
          authenticity_score = EXCLUDED.authenticity_score,
          authenticity_signals = EXCLUDED.authenticity_signals,
          visual_findings = EXCLUDED.visual_findings,
          authenticity_findings = EXCLUDED.authenticity_findings,
          duplicate_findings = EXCLUDED.duplicate_findings,
          composite_risk_score = EXCLUDED.composite_risk_score,
          composite_risk_level = EXCLUDED.composite_risk_level,
          summary_resident = EXCLUDED.summary_resident,
          technical_notes_admin = EXCLUDED.technical_notes_admin,
          updated_at = NOW()
        RETURNING *;
      `;

      // Notice: If ai_analysis did not have a UNIQUE constraint on report_id, let's ensure it has one
      // or handle query safely. Let's inspect existing ai_analysis row:
      const existingCheck = await client.query(`SELECT id, review_state FROM ai_analysis WHERE report_id = $1`, [reportId]);
      
      let savedRow: any;
      if (existingCheck.rows.length > 0) {
        const existingReviewState = existingCheck.rows[0].review_state || AiReviewState.PENDING;
        const updateQuery = `
          UPDATE ai_analysis SET
            job_id = $2,
            streetlight_detected = $3,
            fault_category = $4,
            fault_confidence = $5,
            severity_score = $6,
            duplicate_risk = $7,
            duplicate_of_report_id = $8,
            authenticity_risk = $9,
            authenticity_score = $10,
            authenticity_signals = $11,
            visual_findings = $12,
            authenticity_findings = $13,
            duplicate_findings = $14,
            composite_risk_score = $15,
            composite_risk_level = $16,
            summary_resident = $17,
            technical_notes_admin = $18,
            updated_at = NOW()
          WHERE report_id = $1
          RETURNING *;
        `;
        const res = await client.query(updateQuery, [
          reportId,
          jobId || null,
          visualFindings.streetlightPresent === 'YES',
          faultCategory,
          faultConfidence,
          severityScore,
          duplicateRisk,
          duplicateFindings.exactMatchReportId || null,
          authenticityResult.compositeRiskLevel,
          authenticityResult.compositeRiskScore,
          JSON.stringify(authenticityResult.signals),
          JSON.stringify(visualFindings),
          JSON.stringify(authenticityResult.authenticityFinding),
          JSON.stringify(duplicateFindings),
          authenticityResult.compositeRiskScore,
          authenticityResult.compositeRiskLevel,
          authenticityResult.summaryResident,
          authenticityResult.technicalNotesAdmin,
        ]);
        savedRow = res.rows[0];
      } else {
        const insertQuery = `
          INSERT INTO ai_analysis (
            report_id, job_id, streetlight_detected, fault_category, fault_confidence,
            severity_score, duplicate_risk, duplicate_of_report_id,
            authenticity_risk, authenticity_score, authenticity_signals,
            visual_findings, authenticity_findings, duplicate_findings,
            composite_risk_score, composite_risk_level,
            summary_resident, technical_notes_admin, review_state, updated_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, NOW()
          ) RETURNING *;
        `;
        const res = await client.query(insertQuery, [
          reportId,
          jobId || null,
          visualFindings.streetlightPresent === 'YES',
          faultCategory,
          faultConfidence,
          severityScore,
          duplicateRisk,
          duplicateFindings.exactMatchReportId || null,
          authenticityResult.compositeRiskLevel,
          authenticityResult.compositeRiskScore,
          JSON.stringify(authenticityResult.signals),
          JSON.stringify(visualFindings),
          JSON.stringify(authenticityResult.authenticityFinding),
          JSON.stringify(duplicateFindings),
          authenticityResult.compositeRiskScore,
          authenticityResult.compositeRiskLevel,
          authenticityResult.summaryResident,
          authenticityResult.technicalNotesAdmin,
          AiReviewState.PENDING,
        ]);
        savedRow = res.rows[0];
      }

      // 8. Notice: Report status is NOT modified by AI analysis.
      // AI analysis is strictly advisory. Administrative decisions are made explicitly by municipal staff.

      return formatAiAnalysisRow(savedRow);
    } finally {
      client.release();
    }
  }

  async getAnalysisByReportId(reportId: string): Promise<AiAnalysis | null> {
    const res = await pool.query(
      `
      SELECT a.*, u.full_name as reviewed_by_name
      FROM ai_analysis a
      LEFT JOIN users u ON a.reviewed_by = u.id
      WHERE a.report_id = $1;
      `,
      [reportId]
    );

    if (res.rows.length === 0) return null;
    return formatAiAnalysisRow(res.rows[0]);
  }

  async recordHumanReview(
    reportId: string,
    adminUserId: string,
    reviewState: AiReviewState,
    remarks: string
  ): Promise<AiAnalysis> {
    const res = await pool.query(
      `
      UPDATE ai_analysis
      SET 
        review_state = $1,
        reviewed_by = $2,
        reviewed_at = NOW(),
        review_remarks = $3,
        updated_at = NOW()
      WHERE report_id = $4
      RETURNING *;
      `,
      [reviewState, adminUserId, remarks.trim(), reportId]
    );

    if (res.rows.length === 0) {
      throw new Error('AI analysis record not found for this report.');
    }

    // Record audit log
    await pool.query(
      `
      INSERT INTO audit_logs (
        user_id, action, entity_type, entity_id, details
      ) VALUES ($1, 'REVIEW_AI_ANALYSIS', 'AI_ANALYSIS', $2, $3);
      `,
      [
        adminUserId,
        res.rows[0].id,
        JSON.stringify({ reportId, reviewState, remarks }),
      ]
    );

    return (await this.getAnalysisByReportId(reportId))!;
  }
}

export function formatAiAnalysisRow(row: any): AiAnalysis {
  return {
    id: row.id,
    reportId: row.report_id,
    jobId: row.job_id,
    imageId: row.image_id,
    streetlightDetected: Boolean(row.streetlight_detected),
    faultCategory: row.fault_category,
    faultConfidence: parseFloat(row.fault_confidence || '0'),
    severityScore: parseFloat(row.severity_score || '0'),
    duplicateRisk: row.duplicate_risk,
    duplicateOfReportId: row.duplicate_of_report_id,
    authenticityRisk: row.authenticity_risk,
    authenticityScore: parseFloat(row.authenticity_score || '0'),
    authenticitySignals: Array.isArray(row.authenticity_signals)
      ? row.authenticity_signals
      : typeof row.authenticity_signals === 'string'
      ? JSON.parse(row.authenticity_signals)
      : [],
    visualFindings:
      typeof row.visual_findings === 'string'
        ? JSON.parse(row.visual_findings)
        : row.visual_findings || {},
    authenticityFindings:
      typeof row.authenticity_findings === 'string'
        ? JSON.parse(row.authenticity_findings)
        : row.authenticity_findings || {},
    duplicateFindings:
      typeof row.duplicate_findings === 'string'
        ? JSON.parse(row.duplicate_findings)
        : row.duplicate_findings || { exactMatchFound: false, perceptualMatches: [], evaluationState: 'EVALUATED' },
    compositeRiskScore: parseFloat(row.composite_risk_score || row.authenticity_score || '0'),
    compositeRiskLevel: row.composite_risk_level || row.authenticity_risk || 'LOW',
    summaryResident: row.summary_resident,
    technicalNotesAdmin: row.technical_notes_admin,
    reviewState: row.review_state || AiReviewState.PENDING,
    reviewedBy: row.reviewed_by,
    reviewedByName: row.reviewed_by_name,
    reviewedAt: row.reviewed_at ? new Date(row.reviewed_at).toISOString() : null,
    reviewRemarks: row.review_remarks,
    rawProviderResponse: row.raw_provider_response,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at || row.created_at).toISOString(),
  };
}

export const aiPipelineService = new AiPipelineService();
