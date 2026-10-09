import { Router, Request, Response } from 'express';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';
import { UserRole } from '@streetlight-care/shared';

import {
  adminListReports,
  adminUpdateReportStatus,
} from '../controllers/reportController.js';
import { validateOriginCsrf } from '../middleware/authMiddleware.js';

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

// Phase 3 Minimal Admin Report Management Endpoints
router.get('/reports', requireAuth, requireRole([UserRole.ADMIN]), adminListReports);
router.patch(
  '/reports/:id/status',
  requireAuth,
  requireRole([UserRole.ADMIN]),
  validateOriginCsrf,
  adminUpdateReportStatus
);

export default router;
