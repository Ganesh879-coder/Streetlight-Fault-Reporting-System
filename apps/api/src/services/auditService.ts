import { pool } from '../database/pool.js';
import { AuditLogEntry } from '@streetlight-care/shared';

export async function logAuditEvent(
  userId: string | undefined,
  action: string,
  targetType: string,
  targetId?: string,
  details: Record<string, any> = {},
  ipAddress?: string
): Promise<void> {
  try {
    await pool.query(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [userId || null, action, targetType, targetId || null, JSON.stringify(details), ipAddress || null]
    );
  } catch (err) {
    console.error('Failed to log audit event:', err);
  }
}

export async function getAuditLogs(limit = 100, offset = 0, actionFilter?: string): Promise<{ logs: AuditLogEntry[]; total: number }> {
  let query = `
    SELECT a.*, u.full_name as user_name, u.email as user_email
    FROM audit_logs a
    LEFT JOIN users u ON a.user_id = u.id
  `;
  const params: any[] = [];
  if (actionFilter) {
    params.push(actionFilter);
    query += ` WHERE a.action = $${params.length}`;
  }
  query += ` ORDER BY a.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
  params.push(limit, offset);

  const res = await pool.query(query, params);
  const countRes = await pool.query('SELECT COUNT(*)::int as total FROM audit_logs' + (actionFilter ? ' WHERE action = $1' : ''), actionFilter ? [actionFilter] : []);

  const logs: AuditLogEntry[] = res.rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    userName: r.user_name || 'System / Unauthenticated',
    action: r.action,
    targetType: r.entity_type,
    targetId: r.entity_id,
    details: typeof r.details === 'string' ? JSON.parse(r.details) : r.details || {},
    ipAddress: r.ip_address,
    createdAt: r.created_at.toISOString(),
  }));

  return { logs, total: countRes.rows[0]?.total || 0 };
}
