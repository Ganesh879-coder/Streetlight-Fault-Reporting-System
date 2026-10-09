import { Router } from 'express';
import healthRouter from './health.js';
import authRouter from './auth.js';
import adminRouter from './admin.js';
import evidenceRouter from './evidence.js';
import reportsRouter from './reports.js';

const router = Router();

// Mount system routes
router.use('/health', healthRouter);
router.use('/auth', authRouter);
router.use('/admin', adminRouter);
router.use('/evidence', evidenceRouter);
router.use('/reports', reportsRouter);

export default router;
