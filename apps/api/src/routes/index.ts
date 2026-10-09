import { Router } from 'express';
import healthRouter from './health.js';

const router = Router();

// Mount system health routes
router.use('/health', healthRouter);

export default router;
