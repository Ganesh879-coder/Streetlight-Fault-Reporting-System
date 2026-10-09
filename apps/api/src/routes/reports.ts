import { Router } from 'express';
import {
  submitReport,
  listMyReports,
  getReport,
} from '../controllers/reportController.js';
import { requireAuth, validateOriginCsrf } from '../middleware/authMiddleware.js';

const router = Router();

// Resident reporting routes
router.post('/', requireAuth, validateOriginCsrf, submitReport);
router.get('/my', requireAuth, listMyReports);
router.get('/:id', requireAuth, getReport);

export default router;
