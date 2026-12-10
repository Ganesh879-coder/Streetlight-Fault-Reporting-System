import path from 'path';
import { pool } from '../../database/pool.js';
import { getPrivateStorageProvider } from '../storage/storageProvider.js';
import {
  AiAnalysis,
  AiAnalyticsSummary,
  AiAssessmentOutcome,
  AiFeedbackCategory,
  AiReviewState,
  FaultCategory,
  RiskLevel,
} from '@streetlight-care/shared';
import { visionService } from './detection/visionService.js';
import { duplicateService } from './duplicates/duplicateService.js';
import { computePerceptualHash } from './duplicates/perceptualHash.js';
import { authenticityService } from './authenticity/authenticityService.js';
import { AiConfig } from './aiConfig.js';

export class AiPipelineService {
  async processReport(
    reportId: string,
    jobId?: string,
    overrideConfig?: AiConfig
  ): Promise<AiAnalysis> {
    const startMs = Date.now();
    const client = await pool.connect();
    try {
      // 1. Fetch Report and Evidence Metadata (including streetlight_id for asset duplicate distinction)
      const reportRes = await client.query(
        `
        SELECT
          r.id, r.report_code, r.category, r.description, r.status,
          r.latitude, r.longitude, r.gps_accuracy_meters, r.streetlight_id,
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

      // 2. Read Private Evidence Image Bytes (local disk or Supabase private bucket)
      const storageFilename = path.basename(report.storage_path);
      const storage = getPrivateStorageProvider();
      let imageBuffer: Buffer;
      try {
        imageBuffer = await storage.getObjectBuffer(storageFilename);
      } catch {
        throw new Error(`Private storage file not found at ${storageFilename}`);
      }

      // 3. Compute Perceptual Hash (dHash) if not yet computed
      let phash = report.phash;
      if (!phash) {
        phash = await computePerceptualHash(imageBuffer, report.mime_type);
        await client.query(`UPDATE evidence_uploads SET phash = $1 WHERE id = $2;`, [phash, report.evidence_id]);
        await client.query(`UPDATE images SET phash = $1 WHERE report_id = $2;`, [phash, report.id]);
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

      // 5. Run Enhanced Duplicate Detection (SHA-256 + Spatial pHash + Registered Asset Context)
      const duplicateFindings = await duplicateService.evaluateDuplicates(
        {
          reportId: report.id,
          sha256Hash: report.sha256_hash,
          phash,
          latitude: report.latitude ? parseFloat(report.latitude) : null,
          longitude: report.longitude ? parseFloat(report.longitude) : null,
          streetlightId: report.streetlight_id,
          category: report.category,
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

      // Severity & Category Resolution (do NOT force every image into a fault class)
      let severityScore = 0.2;
      if (visualFindings.visualSeverity === 'HIGH') severityScore = 0.9;
      else if (visualFindings.visualSeverity === 'MEDIUM') severityScore = 0.6;
      else if (visualFindings.visualSeverity === 'LOW') severityScore = 0.3;

      const isMockBaseline = visualFindings.provider === 'mock-vision-v1';
      const faultCategory =
        visualFindings.visibleCategories[0] ||
        (isMockBaseline ? report.category : null);
      const faultConfidence = visualFindings.confidence ?? 0;

      // Determine structured Phase 6 analysis status & outcome
      let analysisStatus = 'COMPLETED';
      if (visualFindings.state === 'UNAVAILABLE' || visualFindings.state === 'FAILED') {
        analysisStatus = 'UNAVAILABLE';
      } else if (visualFindings.state === 'NOT_CONFIGURED') {
        analysisStatus = 'DISABLED';
      } else if (visualFindings.state === 'NOT_SUITABLE') {
        analysisStatus = 'INSUFFICIENT_EVIDENCE';
      } else if (isMockBaseline) {
        analysisStatus = 'MOCK_BASELINE';
      }

      let assessmentOutcome: string =
        visualFindings.assessmentOutcome || AiAssessmentOutcome.NEEDS_MANUAL_REVIEW;
      if (duplicateRisk === RiskLevel.HIGH) {
        assessmentOutcome = AiAssessmentOutcome.POSSIBLE_DUPLICATE;
      } else if (visualFindings.state === 'UNAVAILABLE' || visualFindings.state === 'NOT_CONFIGURED') {
        assessmentOutcome = AiAssessmentOutcome.ANALYSIS_UNAVAILABLE;
      }

      const processingDurationMs = visualFindings.inferenceDurationMs
        ? Math.round(visualFindings.inferenceDurationMs)
        : Math.max(1, Date.now() - startMs);

      const modelName = visualFindings.model || 'unknown';
      const modelVersion = visualFindings.modelVersion || (isMockBaseline ? 'mock-v1' : 'v1.0');
      const predictedClass = visualFindings.predictedOutcomeClass || (faultCategory || 'UNKNOWN');

      const existingCheck = await client.query(`SELECT id FROM ai_analysis WHERE report_id = $1`, [reportId]);

      let savedRow: any;
      if (existingCheck.rows.length > 0) {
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
            provider_name = $19,
            model_name = $20,
            model_version = $21,
            analysis_status = $22,
            assessment_outcome = $23,
            quality_metrics = $24,
            detected_objects = $25,
            predicted_class = $26,
            uncertainty_reasons = $27,
            recommended_action = $28,
            processing_duration_ms = $29,
            error_info = $30,
            is_mock_baseline = $31,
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
          visualFindings.provider,
          modelName,
          modelVersion,
          analysisStatus,
          assessmentOutcome,
          JSON.stringify(visualFindings.qualityAssessment || {}),
          JSON.stringify(visualFindings.detectedObjects || []),
          predictedClass,
          JSON.stringify(visualFindings.uncertaintyReasons || []),
          visualFindings.recommendedAction || 'MANUAL_VERIFICATION',
          processingDurationMs,
          visualFindings.errorDetails || null,
          isMockBaseline,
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
            summary_resident, technical_notes_admin, review_state,
            provider_name, model_name, model_version, analysis_status,
            assessment_outcome, quality_metrics, detected_objects,
            predicted_class, uncertainty_reasons, recommended_action,
            processing_duration_ms, error_info, is_mock_baseline, updated_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16,
            $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30, $31, $32, NOW()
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
          visualFindings.provider,
          modelName,
          modelVersion,
          analysisStatus,
          assessmentOutcome,
          JSON.stringify(visualFindings.qualityAssessment || {}),
          JSON.stringify(visualFindings.detectedObjects || []),
          predictedClass,
          JSON.stringify(visualFindings.uncertaintyReasons || []),
          visualFindings.recommendedAction || 'MANUAL_VERIFICATION',
          processingDurationMs,
          visualFindings.errorDetails || null,
          isMockBaseline,
        ]);
        savedRow = res.rows[0];
      }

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
    remarks: string,
    options: {
      feedbackCategory?: AiFeedbackCategory;
      correctedCategory?: FaultCategory;
      overridePrediction?: boolean;
    } = {}
  ): Promise<AiAnalysis> {
    const feedbackCat =
      options.feedbackCategory ||
      (reviewState === AiReviewState.CONFIRMED
        ? AiFeedbackCategory.CORRECT_PREDICTION
        : options.overridePrediction
        ? AiFeedbackCategory.INCORRECT_CATEGORY
        : reviewState === AiReviewState.INCONCLUSIVE
        ? AiFeedbackCategory.INSUFFICIENT_EVIDENCE
        : AiFeedbackCategory.INCORRECT_PREDICTION);

    const res = await pool.query(
      `
      UPDATE ai_analysis
      SET
        review_state = $1,
        reviewed_by = $2,
        reviewed_at = NOW(),
        review_remarks = $3,
        feedback_category = $4,
        corrected_fault_category = COALESCE($5, corrected_fault_category),
        updated_at = NOW()
      WHERE report_id = $6
      RETURNING *;
      `,
      [
        reviewState,
        adminUserId,
        remarks.trim(),
        feedbackCat,
        options.correctedCategory || null,
        reportId,
      ]
    );

    if (res.rows.length === 0) {
      throw new Error('AI analysis record not found for this report.');
    }

    const row = res.rows[0];

    await pool.query(
      `INSERT INTO ai_feedback_history (
         ai_analysis_id, report_id, admin_user_id, feedback_category,
         previous_predicted_class, corrected_category, review_state, remarks,
         model_name, model_version
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        row.id,
        reportId,
        adminUserId,
        feedbackCat,
        row.predicted_class || row.fault_category || null,
        options.correctedCategory || null,
        reviewState,
        remarks.trim(),
        row.model_name || null,
        row.model_version || null,
      ]
    );

    await pool.query(
      `
      INSERT INTO audit_logs (
        user_id, action, entity_type, entity_id, details
      ) VALUES ($1, 'REVIEW_AI_ANALYSIS', 'AI_ANALYSIS', $2, $3);
      `,
      [
        adminUserId,
        row.id,
        JSON.stringify({
          reportId,
          reviewState,
          feedbackCategory: feedbackCat,
          correctedCategory: options.correctedCategory || null,
          remarks,
        }),
      ]
    );

    return (await this.getAnalysisByReportId(reportId))!;
  }

  async getAiAnalyticsSummary(): Promise<AiAnalyticsSummary> {
    const countsRes = await pool.query(`
      SELECT
        COUNT(*)::int AS total_analyses,
        COUNT(*) FILTER (WHERE analysis_status IN ('COMPLETED', 'MOCK_BASELINE'))::int AS successful_analyses,
        COUNT(*) FILTER (WHERE analysis_status IN ('UNAVAILABLE', 'FAILED'))::int AS failed_analyses,
        COUNT(*) FILTER (WHERE assessment_outcome IN ('NEEDS_MANUAL_REVIEW', 'INSUFFICIENT_EVIDENCE') OR review_state = 'PENDING')::int AS manual_review_cases,
        COUNT(*) FILTER (WHERE duplicate_risk IN ('MEDIUM', 'HIGH') OR assessment_outcome = 'POSSIBLE_DUPLICATE')::int AS possible_duplicates,
        COUNT(*) FILTER (WHERE feedback_category = 'CORRECT_PREDICTION')::int AS admin_agreement_count,
        COUNT(*) FILTER (WHERE feedback_category IS NOT NULL AND feedback_category <> 'CORRECT_PREDICTION')::int AS admin_correction_count,
        AVG(processing_duration_ms) FILTER (WHERE processing_duration_ms IS NOT NULL)::numeric AS avg_duration_ms,
        COUNT(*) FILTER (WHERE is_mock_baseline = FALSE)::int AS real_inference_count,
        COUNT(*) FILTER (WHERE is_mock_baseline = TRUE)::int AS mock_baseline_count
      FROM ai_analysis;
    `);

    const pendingRes = await pool.query(
      `SELECT COUNT(*)::int AS cnt FROM ai_jobs WHERE status IN ('PENDING', 'PROCESSING')`
    );

    const modelRes = await pool.query(`
      SELECT
        COALESCE(model_name, 'unknown') AS model_name,
        COALESCE(model_version, 'unknown') AS model_version,
        is_mock_baseline AS is_mock,
        COUNT(*)::int AS count
      FROM ai_analysis
      GROUP BY model_name, model_version, is_mock_baseline
      ORDER BY count DESC;
    `);

    const feedbackRes = await pool.query(`
      SELECT feedback_category, COUNT(*)::int AS count
      FROM ai_feedback_history
      GROUP BY feedback_category
      ORDER BY count DESC;
    `);

    const c = countsRes.rows[0] || {};
    return {
      totalAnalyses: c.total_analyses || 0,
      successfulAnalyses: c.successful_analyses || 0,
      failedAnalyses: c.failed_analyses || 0,
      pendingJobs: pendingRes.rows[0]?.cnt || 0,
      manualReviewCases: c.manual_review_cases || 0,
      possibleDuplicates: c.possible_duplicates || 0,
      adminAgreementCount: c.admin_agreement_count || 0,
      adminCorrectionCount: c.admin_correction_count || 0,
      avgProcessingDurationMs:
        c.avg_duration_ms !== null && c.avg_duration_ms !== undefined
          ? Math.round(parseFloat(c.avg_duration_ms))
          : null,
      modelDistribution: modelRes.rows.map((r) => ({
        modelName: r.model_name,
        modelVersion: r.model_version,
        count: r.count,
        isMock: Boolean(r.is_mock),
      })),
      feedbackBreakdown: feedbackRes.rows.map((r) => ({
        feedbackCategory: r.feedback_category,
        count: r.count,
      })),
      realInferenceCount: c.real_inference_count || 0,
      mockBaselineCount: c.mock_baseline_count || 0,
    };
  }

  async exportDeidentifiedFeedbackRecords(): Promise<Array<Record<string, any>>> {
    // Strictly de-identified: omits reporter names, emails, phones, and raw disk file paths
    const res = await pool.query(`
      SELECT
        r.report_code,
        r.category AS resident_reported_category,
        r.status AS current_complaint_status,
        r.ward_village AS locality,
        a.provider_name,
        a.model_name,
        a.model_version,
        a.is_mock_baseline,
        a.predicted_class,
        a.fault_confidence,
        a.assessment_outcome,
        a.review_state,
        a.feedback_category,
        a.corrected_fault_category,
        a.quality_metrics,
        a.processing_duration_ms,
        a.created_at
      FROM ai_analysis a
      JOIN reports r ON r.id = a.report_id
      ORDER BY a.created_at DESC
      LIMIT 500;
    `);
    return res.rows;
  }
}

export function formatAiAnalysisRow(row: any): AiAnalysis {
  const parseJson = (val: any, fallback: any) =>
    typeof val === 'string' ? JSON.parse(val) : val || fallback;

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
      : parseJson(row.authenticity_signals, []),
    visualFindings: parseJson(row.visual_findings, {}),
    authenticityFindings: parseJson(row.authenticity_findings, {}),
    duplicateFindings: parseJson(row.duplicate_findings, {
      exactMatchFound: false,
      perceptualMatches: [],
      evaluationState: 'EVALUATED',
    }),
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
    providerName: row.provider_name || 'mock-vision-v1',
    modelName: row.model_name || null,
    modelVersion: row.model_version || null,
    analysisStatus: row.analysis_status || 'COMPLETED',
    assessmentOutcome: row.assessment_outcome || null,
    qualityMetrics: parseJson(row.quality_metrics, null),
    detectedObjects: parseJson(row.detected_objects, []),
    predictedClass: row.predicted_class || null,
    uncertaintyReasons: parseJson(row.uncertainty_reasons, []),
    recommendedAction: row.recommended_action || null,
    processingDurationMs:
      row.processing_duration_ms !== null && row.processing_duration_ms !== undefined
        ? Number(row.processing_duration_ms)
        : null,
    errorInfo: row.error_info || null,
    feedbackCategory: row.feedback_category || null,
    correctedFaultCategory: row.corrected_fault_category || null,
    isMockBaseline: Boolean(row.is_mock_baseline),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at || row.created_at).toISOString(),
  };
}

export const aiPipelineService = new AiPipelineService();
