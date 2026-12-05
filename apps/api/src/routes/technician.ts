import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth, requireRole, validateOriginCsrf } from '../middleware/authMiddleware.js';
import {
  UserRole,
  TechnicianAcceptWorkOrderSchema,
  TechnicianStartRepairSchema,
  TechnicianProgressUpdateSchema,
  TechnicianSubmitCompletionSchema,
} from '@streetlight-care/shared';
import {
  getTechnicianDashboardStats,
  listTechnicianWorkOrders,
  getWorkOrderById,
  acceptWorkOrder,
  startRepairWorkOrder,
  updateWorkOrderProgress,
  submitWorkOrderCompletion,
  MaintenanceError,
} from '../services/maintenanceService.js';

const router = Router();

function handleMaintenanceError(err: any, res: Response, next: NextFunction) {
  if (err instanceof MaintenanceError) {
    return res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
      },
    });
  }
  return next(err);
}

// All routes strictly require authenticated TECHNICIAN role
router.use(requireAuth, requireRole([UserRole.TECHNICIAN]));

router.get('/stats', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const stats = await getTechnicianDashboardStats(req.user!.id);
    return res.status(200).json({ success: true, data: { stats } });
  } catch (err) {
    return handleMaintenanceError(err, res, next);
  }
});

router.get('/work-orders', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workOrders = await listTechnicianWorkOrders(req.user!.id, {
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      priority: typeof req.query.priority === 'string' ? req.query.priority : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    });
    return res.status(200).json({ success: true, data: { workOrders } });
  } catch (err) {
    return handleMaintenanceError(err, res, next);
  }
});

router.get('/work-orders/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workOrder = await getWorkOrderById(req.params.id, req.user!);
    return res.status(200).json({ success: true, data: { workOrder } });
  } catch (err) {
    return handleMaintenanceError(err, res, next);
  }
});

router.post('/work-orders/:id/accept', validateOriginCsrf, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = TechnicianAcceptWorkOrderSchema.parse(req.body || {});
    const workOrder = await acceptWorkOrder(req.params.id, req.user!, input);
    return res.status(200).json({ success: true, data: { workOrder } });
  } catch (err) {
    return handleMaintenanceError(err, res, next);
  }
});

router.post('/work-orders/:id/start', validateOriginCsrf, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = TechnicianStartRepairSchema.parse(req.body || {});
    const workOrder = await startRepairWorkOrder(req.params.id, req.user!, input);
    return res.status(200).json({ success: true, data: { workOrder } });
  } catch (err) {
    return handleMaintenanceError(err, res, next);
  }
});

router.post('/work-orders/:id/progress', validateOriginCsrf, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = TechnicianProgressUpdateSchema.parse(req.body);
    const workOrder = await updateWorkOrderProgress(req.params.id, req.user!, input);
    return res.status(200).json({ success: true, data: { workOrder } });
  } catch (err) {
    return handleMaintenanceError(err, res, next);
  }
});

router.post('/work-orders/:id/complete', validateOriginCsrf, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = TechnicianSubmitCompletionSchema.parse(req.body);
    const workOrder = await submitWorkOrderCompletion(req.params.id, req.user!, input);
    return res.status(200).json({ success: true, data: { workOrder } });
  } catch (err) {
    return handleMaintenanceError(err, res, next);
  }
});

export default router;
