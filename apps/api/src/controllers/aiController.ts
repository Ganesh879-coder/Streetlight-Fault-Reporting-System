import { Request, Response, NextFunction } from 'express';
import {
  UserRole,
  ReviewAiAnalysisSchema,
  RetryAiAnalysisSchema,
} from '@streetlight-care/shared';
import { aiPipelineService } from '../services/ai/aiPipelineService.js';
import { aiJobQueue } from '../services/ai/jobs/jobQueue.js';
import { pool } from '../database/pool.js';

export async function getReportAiAnalysis(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' },
      });
    }

    const reportId = req.params.id;

    // Check report existence and ownership
    const reportRes = await pool.query(
      `SELECT id, user_id, report_code FROM reports WHERE id = $1;`,
      [reportId]
    );

    if (reportRes.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: { code: 'REPORT_NOT_FOUND', message: 'Report not found.' },
      });
    }

    const report = reportRes.rows[0];

    // Authorization: Must be report owner OR an ADMIN
    if (req.user.role !== UserRole.ADMIN && report.user_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'You are not authorized to view AI analysis for another resident’s report.',
        },
      });
    }

    const analysis = await aiPipelineService.getAnalysisByReportId(reportId);
    const job = await aiJobQueue.getJobByReportId(reportId);

    if (!analysis) {
      return res.status(200).json({
        success: true,
        data: {
          analysis: null,
          jobStatus: job?.status || 'PENDING',
          message: 'AI analysis is currently queued or in progress.',
        },
      });
    }

    // Resident sanitized response: omit raw provider dumps, internal technical exceptions
    const sanitizedAnalysis =
      req.user.role === UserRole.ADMIN
        ? analysis
        : {
            id: analysis.id,
            reportId: analysis.reportId,
            streetlightDetected: analysis.streetlightDetected,
            faultCategory: analysis.faultCategory,
            visualSeverity: analysis.visualFindings.visualSeverity,
            observations: analysis.visualFindings.observations,
            limitations: analysis.visualFindings.limitations,
            summaryResident: analysis.summaryResident,
            compositeRiskLevel: analysis.compositeRiskLevel,
            reviewState: analysis.reviewState,
            createdAt: analysis.createdAt,
          };

    return res.status(200).json({
      success: true,
      data: {
        analysis: sanitizedAnalysis,
        jobStatus: job?.status || 'COMPLETED',
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function adminGetReportAiAnalysis(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user || req.user.role !== UserRole.ADMIN) {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Administrator authorization required.' },
      });
    }

    const reportId = req.params.id;
    const analysis = await aiPipelineService.getAnalysisByReportId(reportId);
    const job = await aiJobQueue.getJobByReportId(reportId);

    return res.status(200).json({
      success: true,
      data: {
        analysis,
        job,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function adminRetryAiAnalysis(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user || req.user.role !== UserRole.ADMIN) {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Administrator authorization required.' },
      });
    }

    const reportId = req.params.id;
    const parsed = RetryAiAnalysisSchema.parse(req.body || {});

    const job = await aiJobQueue.retryJobAdmin(reportId, parsed.force);

    // Trigger immediate in-process worker pick-up if desired
    setImmediate(async () => {
      try {
        const claimed = await aiJobQueue.claimNextJob('api-retry-worker');
        if (claimed) await aiJobQueue.processJob(claimed);
      } catch (_e) {
        // Safe worker log
      }
    });

    return res.status(200).json({
      success: true,
      data: { job },
      message: 'AI analysis job re-queued for processing.',
    });
  } catch (error: any) {
    if (error.message?.includes('currently being processed')) {
      return res.status(409).json({
        success: false,
        error: { code: 'JOB_IN_PROGRESS', message: error.message },
      });
    }
    next(error);
  }
}

export async function adminReviewAiAnalysis(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user || req.user.role !== UserRole.ADMIN) {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Administrator authorization required.' },
      });
    }

    const reportId = req.params.id;
    const parsed = ReviewAiAnalysisSchema.parse(req.body);

    const updated = await aiPipelineService.recordHumanReview(
      reportId,
      req.user.id,
      parsed.reviewState,
      parsed.remarks,
      {
        feedbackCategory: parsed.feedbackCategory,
        correctedCategory: parsed.correctedCategory,
        overridePrediction: parsed.overridePrediction,
      }
    );

    return res.status(200).json({
      success: true,
      data: { analysis: updated },
      message: `Administrator human review saved with state '${parsed.reviewState}'.`,
    });
  } catch (error) {
    next(error);
  }
}

export async function adminGetAiAnalytics(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user || req.user.role !== UserRole.ADMIN) {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Administrator authorization required.' },
      });
    }
    const analytics = await aiPipelineService.getAiAnalyticsSummary();
    return res.status(200).json({ success: true, data: { analytics } });
  } catch (error) {
    next(error);
  }
}

export async function adminExportAiFeedback(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user || req.user.role !== UserRole.ADMIN) {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Administrator authorization required.' },
      });
    }
    const records = await aiPipelineService.exportDeidentifiedFeedbackRecords();
    return res.status(200).json({
      success: true,
      data: {
        exportedAt: new Date().toISOString(),
        deidentified: true,
        count: records.length,
        records,
      },
    });
  } catch (error) {
    next(error);
  }
}
