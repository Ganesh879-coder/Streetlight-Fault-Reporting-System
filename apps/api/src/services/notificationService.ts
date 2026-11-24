import { pool } from '../database/pool.js';
import { AppNotification, NotificationType } from '@streetlight-care/shared';

export class NotificationError extends Error {
  statusCode: number;
  code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'NotificationError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

/**
 * Creates an in-app notification for a resident
 */
export async function createNotification(
  userId: string,
  reportId: string | null | undefined,
  title: string,
  message: string,
  type: NotificationType
): Promise<AppNotification> {
  const query = `
    INSERT INTO notifications (user_id, report_id, title, message, type)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING id, user_id, report_id, title, message, type, is_read, created_at;
  `;
  const result = await pool.query(query, [userId, reportId || null, title, message, type]);
  const row = result.rows[0];

  return {
    id: row.id,
    userId: row.user_id,
    reportId: row.report_id || undefined,
    title: row.title,
    message: row.message,
    type: row.type as NotificationType,
    isRead: row.is_read,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

/**
 * Retrieves notifications for a resident with unread count
 */
export async function getUserNotifications(
  userId: string,
  limit = 30,
  offset = 0
): Promise<{ notifications: AppNotification[]; total: number; unreadCount: number }> {
  const countRes = await pool.query(
    'SELECT COUNT(*)::int as total, COUNT(*) FILTER (WHERE is_read = false)::int as unread FROM notifications WHERE user_id = $1',
    [userId]
  );
  const total = countRes.rows[0]?.total || 0;
  const unreadCount = countRes.rows[0]?.unread || 0;

  const query = `
    SELECT id, user_id, report_id, title, message, type, is_read, created_at
    FROM notifications
    WHERE user_id = $1
    ORDER BY created_at DESC
    LIMIT $2 OFFSET $3;
  `;
  const result = await pool.query(query, [userId, limit, offset]);

  const notifications = result.rows.map((row) => ({
    id: row.id,
    userId: row.user_id,
    reportId: row.report_id || undefined,
    title: row.title,
    message: row.message,
    type: row.type as NotificationType,
    isRead: row.is_read,
    createdAt: new Date(row.created_at).toISOString(),
  }));

  return { notifications, total, unreadCount };
}

/**
 * Mark a single notification as read
 */
export async function markNotificationAsRead(id: string, userId: string): Promise<AppNotification> {
  const query = `
    UPDATE notifications
    SET is_read = true
    WHERE id = $1 AND user_id = $2
    RETURNING id, user_id, report_id, title, message, type, is_read, created_at;
  `;
  const result = await pool.query(query, [id, userId]);
  if (result.rows.length === 0) {
    throw new NotificationError(404, 'NOT_FOUND', 'Notification not found.');
  }

  const row = result.rows[0];
  return {
    id: row.id,
    userId: row.user_id,
    reportId: row.report_id || undefined,
    title: row.title,
    message: row.message,
    type: row.type as NotificationType,
    isRead: row.is_read,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

/**
 * Mark all notifications as read for a user
 */
export async function markAllNotificationsAsRead(userId: string): Promise<number> {
  const query = `
    UPDATE notifications
    SET is_read = true
    WHERE user_id = $1 AND is_read = false;
  `;
  const result = await pool.query(query, [userId]);
  return result.rowCount || 0;
}
