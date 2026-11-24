import { Request, Response, NextFunction } from 'express';
import {
  CreateReportSchema,
  UpdateStatusSchema,
  ResolveReportSchema,
  ReportStatus,
  FaultCategory,
} from '@streetlight-care/shared';
import {
  createReport,
  getMyReports,
  getResidentStats,
  getReportById,
  getAllReportsAdmin,
  updateReportStatusAdmin,
  resolveReportAdmin,
  getAdminStats,
  ReportError,
} from '../services/reportService.js';
import { aiJobQueue } from '../services/ai/jobs/jobQueue.js';

export async function submitReport(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHENTICATED',
          message: 'Authentication required to submit a fault report.',
        },
      });
    }

    const parsed = CreateReportSchema.parse(req.body);
    const report = await createReport(req.user.id, parsed);

    // Enqueue durable background AI analysis job without blocking HTTP response
    await aiJobQueue.enqueueJob(report.id);
    if (process.env.NODE_ENV !== 'test') {
      setImmediate(async () => {
        try {
          const claimed = await aiJobQueue.claimNextJob('api-inproc-worker');
          if (claimed) await aiJobQueue.processJob(claimed);
        } catch (_err) {
          // Safe worker log; job remains in queue
        }
      });
    }

    return res.status(201).json({
      success: true,
      data: { report },
      message: 'Streetlight fault report submitted successfully.',
    });
  } catch (error) {
    if (error instanceof ReportError) {
      return res.status(error.statusCode).json({
        success: false,
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }
    next(error);
  }
}

export async function listMyReports(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHENTICATED',
          message: 'Authentication required to list your reports.',
        },
      });
    }

    const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;

    const result = await getMyReports(req.user.id, { page, limit });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getResidentDashboardStats(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHENTICATED',
          message: 'Authentication required to retrieve dashboard statistics.',
        },
      });
    }

    const stats = await getResidentStats(req.user.id);

    return res.status(200).json({
      success: true,
      data: { stats },
    });
  } catch (error) {
    next(error);
  }
}

export async function getReport(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHENTICATED',
          message: 'Authentication required to view report details.',
        },
      });
    }

    const reportId = req.params.id;
    const report = await getReportById(reportId, req.user);

    return res.status(200).json({
      success: true,
      data: { report },
    });
  } catch (error) {
    if (error instanceof ReportError) {
      return res.status(error.statusCode).json({
        success: false,
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }
    next(error);
  }
}

export async function adminListReports(req: Request, res: Response, next: NextFunction) {
  try {
    const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;
    
    // Status filter (single or comma-separated list)
    let status: ReportStatus | ReportStatus[] | undefined;
    if (typeof req.query.status === 'string' && req.query.status.trim().length > 0) {
      if (req.query.status.includes(',')) {
        status = req.query.status.split(',').map((s) => s.trim()) as ReportStatus[];
      } else {
        status = req.query.status.trim() as ReportStatus;
      }
    }

    // Category filter (single or comma-separated list)
    let category: FaultCategory | FaultCategory[] | undefined;
    if (typeof req.query.category === 'string' && req.query.category.trim().length > 0) {
      if (req.query.category.includes(',')) {
        category = req.query.category.split(',').map((c) => c.trim()) as FaultCategory[];
      } else {
        category = req.query.category.trim() as FaultCategory;
      }
    }

    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const sortBy = typeof req.query.sortBy === 'string' ? (req.query.sortBy as any) : undefined;
    const sortOrder = req.query.sortOrder === 'ASC' ? 'ASC' : 'DESC';
    const allForMap = req.query.allForMap === 'true';

    const result = await getAllReportsAdmin({
      page,
      limit,
      status,
      category,
      search,
      sortBy,
      sortOrder,
      allForMap,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function adminGetStats(_req: Request, res: Response, next: NextFunction) {
  try {
    const stats = await getAdminStats();
    return res.status(200).json({
      success: true,
      data: stats,
    });
  } catch (error) {
    next(error);
  }
}

export async function adminUpdateReportStatus(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHENTICATED',
          message: 'Admin authentication required.',
        },
      });
    }

    const reportId = req.params.id;
    const parsed = UpdateStatusSchema.parse(req.body);

    const updated = await updateReportStatusAdmin(reportId, req.user, parsed);

    return res.status(200).json({
      success: true,
      data: { report: updated },
      message: `Report status successfully updated to '${updated.status}'.`,
    });
  } catch (error) {
    if (error instanceof ReportError) {
      return res.status(error.statusCode).json({
        success: false,
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }
    next(error);
  }
}

export async function adminResolveReport(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHENTICATED',
          message: 'Admin authentication required.',
        },
      });
    }

    const reportId = req.params.id;
    const parsed = ResolveReportSchema.parse(req.body);

    const updated = await resolveReportAdmin(reportId, req.user, parsed);

    return res.status(200).json({
      success: true,
      data: { report: updated },
      message: `Report ${updated.reportCode} successfully marked as RESOLVED.`,
    });
  } catch (error) {
    if (error instanceof ReportError) {
      return res.status(error.statusCode).json({
        success: false,
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }
    next(error);
  }
}
