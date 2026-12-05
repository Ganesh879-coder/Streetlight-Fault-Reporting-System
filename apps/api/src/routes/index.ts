import { Router } from 'express';
import healthRouter from './health.js';
import authRouter from './auth.js';
import adminRouter from './admin.js';
import evidenceRouter from './evidence.js';
import reportsRouter from './reports.js';
import streetlightRouter from './streetlightRoutes.js';
import notificationRouter from './notificationRoutes.js';
import technicianRouter from './technician.js';

const router = Router();

// Mount system routes
router.use('/health', healthRouter);
router.use('/auth', authRouter);
router.use('/admin', adminRouter);
router.use('/technician', technicianRouter);
router.use('/evidence', evidenceRouter);
router.use('/reports', reportsRouter);
router.use('/streetlights', streetlightRouter);
router.use('/notifications', notificationRouter);

export default router;
