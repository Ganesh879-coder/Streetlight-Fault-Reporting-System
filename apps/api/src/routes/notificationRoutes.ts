import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import {
  getUserNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  NotificationError,
} from '../services/notificationService.js';

const router = Router();

/**
 * GET /api/v1/notifications
 * Resident retrieves their in-app notifications and unread badge count
 */
router.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 30;
    const offset = req.query.offset ? parseInt(req.query.offset as string, 10) : 0;

    const data = await getUserNotifications(req.user!.id, limit, offset);
    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error: any) {
    console.error('Error fetching notifications:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to fetch notifications.' },
    });
  }
});

/**
 * PATCH /api/v1/notifications/:id/read
 * Mark a single notification as read
 */
router.patch('/:id/read', requireAuth, async (req: Request, res: Response) => {
  try {
    const notification = await markNotificationAsRead(req.params.id, req.user!.id);
    return res.status(200).json({
      success: true,
      data: { notification },
    });
  } catch (error: any) {
    if (error instanceof NotificationError) {
      return res.status(error.statusCode).json({
        success: false,
        error: { code: error.code, message: error.message },
      });
    }
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to update notification.' },
    });
  }
});

/**
 * POST /api/v1/notifications/read-all
 * Mark all unread notifications as read
 */
router.post('/read-all', requireAuth, async (req: Request, res: Response) => {
  try {
    const updatedCount = await markAllNotificationsAsRead(req.user!.id);
    return res.status(200).json({
      success: true,
      data: { updatedCount },
      message: 'All notifications marked as read.',
    });
  } catch (error: any) {
    console.error('Error marking all notifications read:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to mark all notifications as read.' },
    });
  }
});

export default router;
