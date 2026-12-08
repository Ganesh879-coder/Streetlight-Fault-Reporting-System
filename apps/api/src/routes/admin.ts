import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth, requireRole, validateOriginCsrf } from '../middleware/authMiddleware.js';
import {
  UserRole,
  AssignWorkOrderSchema,
  CreateTechnicianSchema,
  ProvisionTechnicianAccountSchema,
  UpdateTechnicianStatusSchema,
  ReassignWorkOrderSchema,
  AdminReviewWorkOrderSchema,
} from '@streetlight-care/shared';

import {
  adminListReports,
  adminUpdateReportStatus,
  adminGetStats,
  adminResolveReport,
} from '../controllers/reportController.js';
import {
  adminGetReportAiAnalysis,
  adminRetryAiAnalysis,
  adminReviewAiAnalysis,
  adminGetAiAnalytics,
  adminExportAiFeedback,
} from '../controllers/aiController.js';
import { getAiConfig } from '../services/ai/aiConfig.js';
import { probeLocalAiServiceHealth } from '../services/ai/providers/localPythonVisionProvider.js';
import { getComprehensiveAdminStats } from '../services/adminAnalyticsService.js';
import {
  listTechnicians,
  createTechnician,
  provisionTechnicianAccount,
  updateTechnicianStatus,
  listWorkOrders,
  getWorkOrderById,
  assignWorkOrder,
  reassignWorkOrder,
  reviewWorkOrderRepair,
  MaintenanceError,
} from '../services/maintenanceService.js';
import { getAuditLogs } from '../services/auditService.js';
import { listResidents, toggleResidentActiveStatus } from '../controllers/residentAdminController.js';

const router = Router();

// Protected admin ping endpoint for role verification
router.get('/ping', requireAuth, requireRole([UserRole.ADMIN]), (req: Request, res: Response) => {
  return res.status(200).json({
    success: true,
    data: {
      message: 'Admin authorization verified successfully.',
      adminId: req.user?.id,
      adminEmail: req.user?.email,
      role: req.user?.role,
    },
  });
});

// Phase 4 Operational Metrics & Comprehensive Analytics
router.get('/stats', requireAuth, requireRole([UserRole.ADMIN]), adminGetStats);
router.get('/analytics/comprehensive', requireAuth, requireRole([UserRole.ADMIN]), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const stats = await getComprehensiveAdminStats();
    return res.status(200).json({ success: true, data: { stats } });
  } catch (err) {
    next(err);
  }
});

// Phase 4 Admin Report Management & Triage Endpoints
router.get('/reports', requireAuth, requireRole([UserRole.ADMIN]), adminListReports);
router.patch(
  '/reports/:id/status',
  requireAuth,
  requireRole([UserRole.ADMIN]),
  validateOriginCsrf,
  adminUpdateReportStatus
);
router.post(
  '/reports/:id/resolution',
  requireAuth,
  requireRole([UserRole.ADMIN]),
  validateOriginCsrf,
  adminResolveReport
);

// AI Verification Endpoints
router.get(
  '/reports/:id/ai-analysis',
  requireAuth,
  requireRole([UserRole.ADMIN]),
  adminGetReportAiAnalysis
);
router.post(
  '/reports/:id/ai-analysis/retry',
  requireAuth,
  requireRole([UserRole.ADMIN]),
  validateOriginCsrf,
  adminRetryAiAnalysis
);
router.post(
  '/reports/:id/ai-analysis/review',
  requireAuth,
  requireRole([UserRole.ADMIN]),
  validateOriginCsrf,
  adminReviewAiAnalysis
);
router.get('/ai/analytics', requireAuth, requireRole([UserRole.ADMIN]), adminGetAiAnalytics);
router.get('/ai/feedback-export', requireAuth, requireRole([UserRole.ADMIN]), adminExportAiFeedback);
router.get('/ai/status', requireAuth, requireRole([UserRole.ADMIN]), async (_req, res) => {
  const cfg = getAiConfig();
  const localHealth = await probeLocalAiServiceHealth(cfg);
  return res.status(200).json({
    success: true,
    data: {
      providerMode: cfg.providerMode,
      visionProvider: cfg.visionProvider,
      visionModel: cfg.visionModel,
      localAiService: localHealth,
    },
  });
});

// Maintenance & Technicians Endpoints
router.get('/technicians', requireAuth, requireRole([UserRole.ADMIN]), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const technicians = await listTechnicians();
    return res.status(200).json({ success: true, data: { technicians } });
  } catch (err) {
    next(err);
  }
});

router.post('/technicians', requireAuth, requireRole([UserRole.ADMIN]), validateOriginCsrf, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = CreateTechnicianSchema.parse(req.body);
    const tech = await createTechnician(input, req.user!.id);
    return res.status(201).json({ success: true, data: { technician: tech } });
  } catch (err) {
    if (err instanceof MaintenanceError) {
      return res.status(err.statusCode).json({ success: false, error: { code: err.code, message: err.message } });
    }
    next(err);
  }
});

router.post('/technicians/:id/account', requireAuth, requireRole([UserRole.ADMIN]), validateOriginCsrf, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = ProvisionTechnicianAccountSchema.parse(req.body);
    const technician = await provisionTechnicianAccount(req.params.id, input, req.user!.id);
    return res.status(200).json({ success: true, data: { technician } });
  } catch (err) {
    if (err instanceof MaintenanceError) {
      return res.status(err.statusCode).json({ success: false, error: { code: err.code, message: err.message } });
    }
    next(err);
  }
});

router.patch('/technicians/:id', requireAuth, requireRole([UserRole.ADMIN]), validateOriginCsrf, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = UpdateTechnicianStatusSchema.parse(req.body);
    const technician = await updateTechnicianStatus(req.params.id, input, req.user!.id);
    return res.status(200).json({ success: true, data: { technician } });
  } catch (err) {
    if (err instanceof MaintenanceError) {
      return res.status(err.statusCode).json({ success: false, error: { code: err.code, message: err.message } });
    }
    next(err);
  }
});

router.get('/work-orders', requireAuth, requireRole([UserRole.ADMIN]), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orders = await listWorkOrders();
    return res.status(200).json({ success: true, data: { workOrders: orders } });
  } catch (err) {
    next(err);
  }
});

router.get('/work-orders/:id', requireAuth, requireRole([UserRole.ADMIN]), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workOrder = await getWorkOrderById(req.params.id, req.user!);
    return res.status(200).json({ success: true, data: { workOrder } });
  } catch (err) {
    if (err instanceof MaintenanceError) {
      return res.status(err.statusCode).json({ success: false, error: { code: err.code, message: err.message } });
    }
    next(err);
  }
});

router.post('/work-orders/assign', requireAuth, requireRole([UserRole.ADMIN]), validateOriginCsrf, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = AssignWorkOrderSchema.parse(req.body);
    const order = await assignWorkOrder(input, req.user!.id);
    return res.status(201).json({ success: true, data: { workOrder: order } });
  } catch (err: any) {
    if (err instanceof MaintenanceError) {
      return res.status(err.statusCode).json({ success: false, error: { code: err.code, message: err.message } });
    }
    if (err.statusCode === 404) {
      return res.status(404).json({ success: false, error: { message: err.message } });
    }
    if (err.message && err.message.includes('already has an active work order')) {
      return res.status(400).json({ success: false, error: { message: err.message } });
    }
    next(err);
  }
});

router.post('/work-orders/:id/review', requireAuth, requireRole([UserRole.ADMIN]), validateOriginCsrf, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = AdminReviewWorkOrderSchema.parse(req.body);
    const workOrder = await reviewWorkOrderRepair(req.params.id, req.user!, input);
    return res.status(200).json({ success: true, data: { workOrder } });
  } catch (err) {
    if (err instanceof MaintenanceError) {
      return res.status(err.statusCode).json({ success: false, error: { code: err.code, message: err.message } });
    }
    next(err);
  }
});

router.post('/work-orders/:id/reassign', requireAuth, requireRole([UserRole.ADMIN]), validateOriginCsrf, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = ReassignWorkOrderSchema.parse(req.body);
    const workOrder = await reassignWorkOrder(req.params.id, input, req.user!.id);
    return res.status(200).json({ success: true, data: { workOrder } });
  } catch (err) {
    if (err instanceof MaintenanceError) {
      return res.status(err.statusCode).json({ success: false, error: { code: err.code, message: err.message } });
    }
    next(err);
  }
});

// Resident Management Endpoints
router.get('/residents', requireAuth, requireRole([UserRole.ADMIN]), listResidents);
router.patch('/residents/:id/status', requireAuth, requireRole([UserRole.ADMIN]), validateOriginCsrf, toggleResidentActiveStatus);

// Audit Logs Endpoints
router.get('/audit-logs', requireAuth, requireRole([UserRole.ADMIN]), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const limit = Number(req.query.limit) || 100;
    const offset = Number(req.query.offset) || 0;
    const action = typeof req.query.action === 'string' ? req.query.action : undefined;
    const logsData = await getAuditLogs(limit, offset, action);
    return res.status(200).json({ success: true, data: logsData });
  } catch (err) {
    next(err);
  }
});

export default router;
