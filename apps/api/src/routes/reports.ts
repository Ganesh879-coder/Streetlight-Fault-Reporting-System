import { Router } from 'express';
import {
  submitReport,
  listMyReports,
  getResidentDashboardStats,
  getReport,
} from '../controllers/reportController.js';
import { getReportAiAnalysis } from '../controllers/aiController.js';
import { requireAuth, validateOriginCsrf } from '../middleware/authMiddleware.js';

const router = Router();

// Resident reporting routes
router.post('/', requireAuth, validateOriginCsrf, submitReport);
router.get('/my', requireAuth, listMyReports);
router.get('/my/stats', requireAuth, getResidentDashboardStats);
router.get('/:id', requireAuth, getReport);
router.get('/:id/ai-analysis', requireAuth, getReportAiAnalysis);

export default router;
