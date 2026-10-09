import { pool } from '../database/pool.js';
import {
  Report,
  ReportStatus,
  FaultCategory,
  CreateReportInput,
  UpdateStatusInput,
  User,
  UserRole,
  isAllowedStatusTransition,
  ALLOWED_STATUS_TRANSITIONS,
} from '@streetlight-care/shared';

export class ReportError extends Error {
  statusCode: number;
  code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'ReportError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

/**
 * Format a database row into a clean Report domain object
 */
function formatReportRow(row: any): Report {
  return {
    id: row.id,
    reportCode: row.report_code,
    userId: row.user_id,
    userFullName: row.user_full_name || undefined,
    category: row.category as FaultCategory,
    description: row.description,
    status: row.status as ReportStatus,
    latitude: parseFloat(row.latitude),
    longitude: parseFloat(row.longitude),
    gpsAccuracyMeters: row.gps_accuracy_meters ? parseFloat(row.gps_accuracy_meters) : undefined,
    addressText: row.address_text || undefined,
    wardVillage: row.ward_village || 'Macche, Belagavi',
    evidenceId: row.evidence_id || undefined,
    imageUrl: row.evidence_id ? `/api/v1/evidence/${row.evidence_id}/image` : undefined,
    sha256Hash: row.sha256_hash || undefined,
    resolvedAt: row.resolved_at ? new Date(row.resolved_at).toISOString() : undefined,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
    statusHistory: row.status_history || undefined,
  };
}

/**
 * Create a new streetlight fault report backed by staged evidence
 * Operates inside a strict PostgreSQL transaction with row locks to prevent concurrency races.
 */
export async function createReport(userId: string, input: CreateReportInput): Promise<Report> {
  if (!input.evidenceId) {
    throw new ReportError(
      400,
      'MISSING_EVIDENCE',
      'A valid staged photograph evidence ID is required to submit a report.'
    );
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Lock and inspect staged evidence record
    const evidenceRes = await client.query(
      `SELECT * FROM evidence_uploads WHERE id = $1 FOR UPDATE`,
      [input.evidenceId]
    );

    if (evidenceRes.rows.length === 0) {
      throw new ReportError(
        404,
        'EVIDENCE_NOT_FOUND',
        'Referenced evidence upload does not exist.'
      );
    }

    const evidence = evidenceRes.rows[0];

    // 2. Validate evidence ownership
    if (evidence.user_id !== userId) {
      throw new ReportError(
        403,
        'EVIDENCE_NOT_OWNED',
        'You cannot attach evidence uploaded by another resident.'
      );
    }

    // 3. Verify evidence is not expired
    const now = new Date();
    if (new Date(evidence.expires_at) <= now) {
      throw new ReportError(
        400,
        'EVIDENCE_EXPIRED',
        'Staged evidence has expired. Please capture a fresh photo of the streetlight.'
      );
    }

    // 4. Verify evidence has not already been attached to another report
    if (evidence.status === 'ATTACHED') {
      throw new ReportError(
        409,
        'EVIDENCE_ALREADY_ATTACHED',
        'This photographic evidence has already been attached to a submitted report.'
      );
    }

    // 5. Generate human-readable, unique report code safely under concurrency via sequence
    const seqRes = await client.query(`SELECT nextval('report_code_seq') as seq_val`);
    const seqVal = seqRes.rows[0].seq_val;
    const currentYear = new Date().getFullYear();
    const reportCode = `SLC-${currentYear}-${String(seqVal).padStart(6, '0')}`;

    // 6. Inherit verified location from staged evidence
    const latitude = evidence.latitude;
    const longitude = evidence.longitude;
    const gpsAccuracy = evidence.gps_accuracy_meters;
    const wardVillage = 'Macche, Belagavi';

    // 7. Insert report record
    const insertReportQuery = `
      INSERT INTO reports (
        report_code, user_id, category, description, status,
        latitude, longitude, gps_accuracy_meters, address_text, ward_village, evidence_id
      ) VALUES ($1, $2, $3, $4, 'SUBMITTED', $5, $6, $7, $8, $9, $10)
      RETURNING *;
    `;
    const reportRes = await client.query(insertReportQuery, [
      reportCode,
      userId,
      input.category,
      input.description.trim(),
      latitude,
      longitude,
      gpsAccuracy,
      input.addressText?.trim() || null,
      wardVillage,
      evidence.id,
    ]);
    const newReport = reportRes.rows[0];

    // 8. Insert into persistent images table for relational integrity
    await client.query(
      `
      INSERT INTO images (
        report_id, image_type, storage_path, file_size_bytes, mime_type, sha256_hash, metadata
      ) VALUES ($1, 'INITIAL_REPORT', $2, $3, $4, $5, $6);
      `,
      [
        newReport.id,
        evidence.storage_path,
        evidence.file_size_bytes,
        evidence.mime_type,
        evidence.sha256_hash,
        JSON.stringify({
          evidenceId: evidence.id,
          widthPx: evidence.width_px,
          heightPx: evidence.height_px,
          clientCapturedAt: evidence.client_captured_at,
          isOutsideStudyArea: evidence.is_outside_study_area,
          distanceFromCenterKm: evidence.distance_from_center_km,
        }),
      ]
    );

    // 9. Update evidence_uploads status to ATTACHED
    await client.query(
      `
      UPDATE evidence_uploads 
      SET status = 'ATTACHED', report_id = $1, updated_at = NOW() 
      WHERE id = $2;
      `,
      [newReport.id, evidence.id]
    );

    // 10. Record initial status history entry
    const historyRes = await client.query(
      `
      INSERT INTO status_history (
        report_id, old_status, new_status, changed_by, remarks
      ) VALUES ($1, NULL, 'SUBMITTED', $2, 'Fault report submitted by resident with photographic evidence.')
      RETURNING *;
      `,
      [newReport.id, userId]
    );

    // 11. Record general audit log
    await client.query(
      `
      INSERT INTO audit_logs (
        user_id, action, entity_type, entity_id, details
      ) VALUES ($1, 'CREATE_REPORT', 'REPORT', $2, $3);
      `,
      [
        userId,
        newReport.id,
        JSON.stringify({
          reportCode,
          category: input.category,
          evidenceId: evidence.id,
        }),
      ]
    );

    await client.query('COMMIT');

    const formatted = formatReportRow(newReport);
    formatted.sha256Hash = evidence.sha256_hash;
    formatted.statusHistory = [
      {
        id: historyRes.rows[0].id,
        reportId: newReport.id,
        newStatus: ReportStatus.SUBMITTED,
        changedBy: userId,
        remarks: historyRes.rows[0].remarks,
        createdAt: new Date(historyRes.rows[0].created_at).toISOString(),
      },
    ];

    return formatted;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * List reports filed by the currently authenticated resident
 */
export async function getMyReports(
  userId: string,
  options: { page?: number; limit?: number } = {}
): Promise<{ reports: Report[]; total: number; page: number; limit: number; totalPages: number }> {
  const page = Math.max(1, options.page || 1);
  const limit = Math.min(50, Math.max(1, options.limit || 20));
  const offset = (page - 1) * limit;

  const countRes = await pool.query(
    'SELECT COUNT(*)::int as count FROM reports WHERE user_id = $1',
    [userId]
  );
  const total = countRes.rows[0]?.count || 0;

  const reportsQuery = `
    SELECT r.*, e.sha256_hash
    FROM reports r
    LEFT JOIN evidence_uploads e ON r.evidence_id = e.id
    WHERE r.user_id = $1
    ORDER BY r.created_at DESC
    LIMIT $2 OFFSET $3;
  `;
  const reportsRes = await pool.query(reportsQuery, [userId, limit, offset]);

  const reports = reportsRes.rows.map(formatReportRow);
  const totalPages = Math.ceil(total / limit) || 1;

  return { reports, total, page, limit, totalPages };
}

/**
 * Get single report by ID with full status timeline and attached evidence
 * Enforces ownership access: Residents can only access their own reports.
 * Admins can access any report.
 */
export async function getReportById(reportId: string, currentUser: User): Promise<Report> {
  const reportQuery = `
    SELECT r.*, u.full_name as user_full_name, e.sha256_hash
    FROM reports r
    LEFT JOIN users u ON r.user_id = u.id
    LEFT JOIN evidence_uploads e ON r.evidence_id = e.id
    WHERE r.id = $1;
  `;
  const reportRes = await pool.query(reportQuery, [reportId]);

  if (reportRes.rows.length === 0) {
    throw new ReportError(404, 'REPORT_NOT_FOUND', 'Report not found.');
  }

  const row = reportRes.rows[0];

  // Authorization barrier
  if (currentUser.role !== UserRole.ADMIN && row.user_id !== currentUser.id) {
    throw new ReportError(
      403,
      'FORBIDDEN',
      'You do not have permission to view this report.'
    );
  }

  // Fetch full status history timeline
  const historyQuery = `
    SELECT sh.*, u.full_name as changed_by_name, u.role as changed_by_role
    FROM status_history sh
    LEFT JOIN users u ON sh.changed_by = u.id
    WHERE sh.report_id = $1
    ORDER BY sh.created_at ASC;
  `;
  const historyRes = await pool.query(historyQuery, [reportId]);

  const report = formatReportRow(row);
  report.statusHistory = historyRes.rows.map((h) => ({
    id: h.id,
    reportId: h.report_id,
    oldStatus: h.old_status as ReportStatus | undefined,
    newStatus: h.new_status as ReportStatus,
    changedBy: h.changed_by,
    changedByName: h.changed_by_name || undefined,
    remarks: h.remarks,
    createdAt: new Date(h.created_at).toISOString(),
  }));

  return report;
}

/**
 * Administrative API: List all resident reports with filtering and pagination
 */
export async function getAllReportsAdmin(
  options: {
    page?: number;
    limit?: number;
    status?: ReportStatus;
    category?: FaultCategory;
  } = {}
): Promise<{ reports: Report[]; total: number; page: number; limit: number; totalPages: number }> {
  const page = Math.max(1, options.page || 1);
  const limit = Math.min(50, Math.max(1, options.limit || 20));
  const offset = (page - 1) * limit;

  const conditions: string[] = [];
  const params: any[] = [];
  let paramIndex = 1;

  if (options.status) {
    conditions.push(`r.status = $${paramIndex++}`);
    params.push(options.status);
  }

  if (options.category) {
    conditions.push(`r.category = $${paramIndex++}`);
    params.push(options.category);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countQuery = `SELECT COUNT(*)::int as count FROM reports r ${whereClause}`;
  const countRes = await pool.query(countQuery, params);
  const total = countRes.rows[0]?.count || 0;

  const reportsQuery = `
    SELECT r.*, u.full_name as user_full_name, e.sha256_hash
    FROM reports r
    LEFT JOIN users u ON r.user_id = u.id
    LEFT JOIN evidence_uploads e ON r.evidence_id = e.id
    ${whereClause}
    ORDER BY r.created_at DESC
    LIMIT $${paramIndex++} OFFSET $${paramIndex++};
  `;
  params.push(limit, offset);

  const reportsRes = await pool.query(reportsQuery, params);
  const reports = reportsRes.rows.map(formatReportRow);
  const totalPages = Math.ceil(total / limit) || 1;

  return { reports, total, page, limit, totalPages };
}

/**
 * Administrative API: Transition report status with required remarks
 * Validates against allowed status state machine.
 */
export async function updateReportStatusAdmin(
  reportId: string,
  adminUser: User,
  input: UpdateStatusInput
): Promise<Report> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Lock and inspect current report record
    const reportRes = await client.query(
      `SELECT * FROM reports WHERE id = $1 FOR UPDATE;`,
      [reportId]
    );

    if (reportRes.rows.length === 0) {
      throw new ReportError(404, 'REPORT_NOT_FOUND', 'Report not found.');
    }

    const currentReport = reportRes.rows[0];
    const currentStatus = currentReport.status as ReportStatus;
    const newStatus = input.newStatus;

    // 2. Validate state machine transition
    if (!isAllowedStatusTransition(currentStatus, newStatus)) {
      const allowedNext = ALLOWED_STATUS_TRANSITIONS[currentStatus] || [];
      throw new ReportError(
        400,
        'INVALID_STATUS_TRANSITION',
        `Transition from '${currentStatus}' to '${newStatus}' is not permitted. Permitted transitions from '${currentStatus}': [${allowedNext.join(', ')}]`
      );
    }

    // 3. Update report status and resolved_at timestamp
    const updateQuery = `
      UPDATE reports
      SET 
        status = $1::varchar,
        resolved_at = (CASE WHEN $1::varchar = 'RESOLVED' THEN NOW() ELSE resolved_at END),
        updated_at = NOW()
      WHERE id = $2
      RETURNING *;
    `;
    const updatedRes = await client.query(updateQuery, [newStatus, reportId]);
    const updatedReport = updatedRes.rows[0];

    // 4. Record status history entry
    await client.query(
      `
      INSERT INTO status_history (
        report_id, old_status, new_status, changed_by, remarks
      ) VALUES ($1, $2, $3, $4, $5);
      `,
      [reportId, currentStatus, newStatus, adminUser.id, input.remarks.trim()]
    );

    // 5. Record audit log entry
    await client.query(
      `
      INSERT INTO audit_logs (
        user_id, action, entity_type, entity_id, details
      ) VALUES ($1, 'UPDATE_REPORT_STATUS', 'REPORT', $2, $3);
      `,
      [
        adminUser.id,
        reportId,
        JSON.stringify({
          oldStatus: currentStatus,
          newStatus,
          remarks: input.remarks.trim(),
        }),
      ]
    );

    await client.query('COMMIT');

    // Fetch refreshed report with complete history
    return await getReportById(reportId, adminUser);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
