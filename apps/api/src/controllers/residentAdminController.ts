import { Request, Response, NextFunction } from 'express';
import { pool } from '../database/pool.js';
import { logAuditEvent } from '../services/auditService.js';

export async function listResidents(req: Request, res: Response, next: NextFunction) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    let query = `
      SELECT
        u.id, u.email, u.full_name, u.phone, u.is_active, u.created_at,
        COUNT(r.id)::int as complaint_count,
        MAX(r.created_at) as last_complaint_at
      FROM users u
      LEFT JOIN reports r ON u.id = r.user_id
      WHERE u.role = 'RESIDENT'
    `;
    const params: any[] = [];
    if (search) {
      params.push(`%${search}%`);
      query += ` AND (LOWER(u.full_name) LIKE $1 OR LOWER(u.email) LIKE $1 OR u.phone LIKE $1)`;
    }
    query += ` GROUP BY u.id ORDER BY u.created_at DESC LIMIT 100`;

    const result = await pool.query(query, params);
    const residents = result.rows.map((r) => ({
      id: r.id,
      email: r.email,
      fullName: r.full_name,
      phone: r.phone,
      isActive: r.is_active,
      createdAt: r.created_at.toISOString(),
      complaintCount: r.complaint_count || 0,
      lastComplaintAt: r.last_complaint_at?.toISOString() || null,
    }));

    return res.status(200).json({ success: true, data: { residents } });
  } catch (err) {
    next(err);
  }
}

export async function toggleResidentActiveStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    const result = await pool.query(
      `UPDATE users SET is_active = $1, updated_at = NOW() WHERE id = $2 AND role = 'RESIDENT' RETURNING id, email, full_name, is_active`,
      [Boolean(isActive), id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, error: { message: 'Resident not found' } });
    }

    await logAuditEvent(req.user?.id, 'TOGGLE_RESIDENT_STATUS', 'USER', id, { isActive });

    return res.status(200).json({ success: true, data: { resident: result.rows[0] } });
  } catch (err) {
    next(err);
  }
}
