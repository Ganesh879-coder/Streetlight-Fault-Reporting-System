import { Request, Response, NextFunction } from 'express';
import {
  CreateReportSchema,
  UpdateStatusSchema,
  ReportStatus,
  FaultCategory,
} from '@streetlight-care/shared';
import {
  createReport,
  getMyReports,
  getReportById,
  getAllReportsAdmin,
  updateReportStatusAdmin,
  ReportError,
} from '../services/reportService.js';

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
    const status = req.query.status as ReportStatus | undefined;
    const category = req.query.category as FaultCategory | undefined;

    const result = await getAllReportsAdmin({ page, limit, status, category });

    return res.status(200).json({
      success: true,
      data: result,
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
