import { pool } from '../database/pool.js';
import {
  Report,
  ReportStatus,
  FaultCategory,
  CreateReportInput,
  UpdateStatusInput,
  ResolveReportInput,
  AdminStats,
  AdminReportsFilter,
  ResidentStats,
  NotificationType,
  User,
  UserRole,
  isAllowedStatusTransition,
  ALLOWED_STATUS_TRANSITIONS,
  detectBelagaviLocality,
} from '@streetlight-care/shared';
import { findNearestStreetlight } from './streetlightService.js';
import { createNotification } from './notificationService.js';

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
    streetlightId: row.streetlight_id || undefined,
    streetlightPoleNumber: row.streetlight_pole_number || undefined,
    imageUrl: row.evidence_id ? `/api/v1/evidence/${row.evidence_id}/image` : undefined,
    sha256Hash: row.sha256_hash || undefined,
    repairEvidenceId: row.repair_evidence_id || undefined,
    repairImageUrl: row.repair_evidence_id ? `/api/v1/evidence/${row.repair_evidence_id}/image` : undefined,
    repairSha256Hash: row.repair_sha256_hash || undefined,
    resolvedBy: row.resolved_by || undefined,
    resolvedByName: row.resolved_by_name || undefined,
    resolutionNotes: row.resolution_notes || undefined,
    resolvedAt: row.resolved_at ? new Date(row.resolved_at).toISOString() : undefined,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
    statusHistory: row.status_history || undefined,
    images: row.images || undefined,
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
    const wardVillage = detectBelagaviLocality(parseFloat(latitude), parseFloat(longitude));

    // Determine streetlight linkage: explicit confirmation or unambiguous nearest registered within 75m
    let linkedStreetlightId: string | null = input.streetlightId || null;
    if (!linkedStreetlightId) {
      const nearest = await findNearestStreetlight(parseFloat(latitude), parseFloat(longitude), 75);
      // Auto-link only when unambiguous; if multiple candidate poles are within close range, require manual confirmation
      if (nearest && !nearest.isAmbiguous) {
        linkedStreetlightId = nearest.id;
      }
    }

    // 7. Insert report record
    const insertReportQuery = `
      INSERT INTO reports (
        report_code, user_id, category, description, status,
        latitude, longitude, gps_accuracy_meters, address_text, ward_village, evidence_id, streetlight_id
      ) VALUES ($1, $2, $3, $4, 'SUBMITTED', $5, $6, $7, $8, $9, $10, $11)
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
      linkedStreetlightId,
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

    try {
      await createNotification(
        userId,
        newReport.id,
        'Complaint Submitted',
        `Complaint #${reportCode} has been submitted successfully and is queued for verification.`,
        'SUBMITTED'
      );
    } catch (_e) {
      // Non-blocking notification
    }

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
    SELECT 
      r.*, 
      u.full_name as user_full_name, 
      ru.full_name as resolved_by_name,
      e.sha256_hash,
      re.sha256_hash as repair_sha256_hash
    FROM reports r
    LEFT JOIN users u ON r.user_id = u.id
    LEFT JOIN users ru ON r.resolved_by = ru.id
    LEFT JOIN evidence_uploads e ON r.evidence_id = e.id
    LEFT JOIN evidence_uploads re ON r.repair_evidence_id = re.id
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

  // Fetch all images for before/after comparison
  const imagesQuery = `
    SELECT 
      i.id,
      i.image_type,
      i.storage_path,
      i.file_size_bytes,
      i.mime_type,
      i.sha256_hash,
      i.metadata,
      i.created_at
    FROM images i
    WHERE i.report_id = $1
    ORDER BY i.created_at ASC;
  `;
  const imagesRes = await pool.query(imagesQuery, [reportId]);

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

  report.images = imagesRes.rows.map((img) => {
    const evidenceId = img.metadata?.evidenceId;
    const streamUrl = evidenceId
      ? `/api/v1/evidence/${evidenceId}/image`
      : img.image_type === 'INITIAL_REPORT' && row.evidence_id
        ? `/api/v1/evidence/${row.evidence_id}/image`
        : row.repair_evidence_id
          ? `/api/v1/evidence/${row.repair_evidence_id}/image`
          : `/api/v1/evidence/${row.evidence_id}/image`;

    return {
      id: img.id,
      imageType: img.image_type,
      imageUrl: streamUrl,
      sha256Hash: img.sha256_hash,
      fileSizeBytes: parseInt(img.file_size_bytes, 10),
      mimeType: img.mime_type,
      createdAt: new Date(img.created_at).toISOString(),
    };
  });

  return report;
}

/**
 * Administrative API: List all resident reports with filtering, searching, and pagination
 */
export async function getAllReportsAdmin(
  options: AdminReportsFilter = {}
): Promise<{ reports: Report[]; total: number; page: number; limit: number; totalPages: number }> {
  const page = Math.max(1, options.page || 1);
  const limit = options.allForMap ? 500 : Math.min(100, Math.max(1, options.limit || 20));
  const offset = options.allForMap ? 0 : (page - 1) * limit;

  const conditions: string[] = [];
  const params: any[] = [];
  let paramIndex = 1;

  if (options.status) {
    if (Array.isArray(options.status)) {
      if (options.status.length > 0) {
        conditions.push(`r.status = ANY($${paramIndex++})`);
        params.push(options.status);
      }
    } else {
      conditions.push(`r.status = $${paramIndex++}`);
      params.push(options.status);
    }
  }

  if (options.category) {
    if (Array.isArray(options.category)) {
      if (options.category.length > 0) {
        conditions.push(`r.category = ANY($${paramIndex++})`);
        params.push(options.category);
      }
    } else {
      conditions.push(`r.category = $${paramIndex++}`);
      params.push(options.category);
    }
  }

  if (options.search && options.search.trim().length > 0) {
    const term = `%${options.search.trim()}%`;
    conditions.push(
      `(r.report_code ILIKE $${paramIndex} OR r.description ILIKE $${paramIndex} OR r.address_text ILIKE $${paramIndex} OR u.full_name ILIKE $${paramIndex} OR r.category::text ILIKE $${paramIndex})`
    );
    params.push(term);
    paramIndex++;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countQuery = `
    SELECT COUNT(*)::int as count 
    FROM reports r 
    LEFT JOIN users u ON r.user_id = u.id
    ${whereClause}
  `;
  const countRes = await pool.query(countQuery, params);
  const total = countRes.rows[0]?.count || 0;

  // Sorting
  let sortColumn = 'r.created_at';
  if (options.sortBy === 'updatedAt') sortColumn = 'r.updated_at';
  else if (options.sortBy === 'reportCode') sortColumn = 'r.report_code';
  else if (options.sortBy === 'category') sortColumn = 'r.category';
  else if (options.sortBy === 'status') sortColumn = 'r.status';

  const sortOrder = options.sortOrder === 'ASC' ? 'ASC' : 'DESC';

  const reportsQuery = `
    SELECT 
      r.*, 
      u.full_name as user_full_name, 
      ru.full_name as resolved_by_name,
      e.sha256_hash,
      re.sha256_hash as repair_sha256_hash
    FROM reports r
    LEFT JOIN users u ON r.user_id = u.id
    LEFT JOIN users ru ON r.resolved_by = ru.id
    LEFT JOIN evidence_uploads e ON r.evidence_id = e.id
    LEFT JOIN evidence_uploads re ON r.repair_evidence_id = re.id
    ${whereClause}
    ORDER BY ${sortColumn} ${sortOrder}
    LIMIT $${paramIndex++} OFFSET $${paramIndex++};
  `;
  params.push(limit, offset);

  const reportsRes = await pool.query(reportsQuery, params);
  const reports = reportsRes.rows.map(formatReportRow);
  const totalPages = Math.ceil(total / limit) || 1;

  return { reports, total, page, limit, totalPages };
}

/**
 * Administrative API: Compute aggregate KPI metrics, category breakdowns, and weekly trends
 */
export async function getAdminStats(): Promise<AdminStats> {
  // 1. Total and status counts
  const statusRes = await pool.query(`
    SELECT status, COUNT(*)::int as count
    FROM reports
    GROUP BY status;
  `);

  const statusCounts: Record<ReportStatus, number> = {
    [ReportStatus.SUBMITTED]: 0,
    [ReportStatus.AI_REVIEW]: 0,
    [ReportStatus.PENDING_VERIFICATION]: 0,
    [ReportStatus.VERIFIED]: 0,
    [ReportStatus.IN_PROGRESS]: 0,
    [ReportStatus.RESOLVED]: 0,
    [ReportStatus.DUPLICATE]: 0,
    [ReportStatus.REJECTED]: 0,
    [ReportStatus.NEEDS_MORE_INFORMATION]: 0,
  };

  let totalReports = 0;
  for (const row of statusRes.rows) {
    const s = row.status as ReportStatus;
    const c = parseInt(row.count, 10);
    if (s in statusCounts) {
      statusCounts[s] = c;
    }
    totalReports += c;
  }

  // 2. Category counts
  const categoryRes = await pool.query(`
    SELECT category, COUNT(*)::int as count
    FROM reports
    GROUP BY category;
  `);

  const categoryCounts: Record<FaultCategory, number> = {
    [FaultCategory.OUTAGE]: 0,
    [FaultCategory.FLICKERING]: 0,
    [FaultCategory.BROKEN_FIXTURE]: 0,
    [FaultCategory.DAY_BURNING]: 0,
    [FaultCategory.EXPOSED_WIRING]: 0,
    [FaultCategory.POLE_DAMAGE]: 0,
    [FaultCategory.OTHER]: 0,
  };

  for (const row of categoryRes.rows) {
    const cat = row.category as FaultCategory;
    const c = parseInt(row.count, 10);
    if (cat in categoryCounts) {
      categoryCounts[cat] = c;
    }
  }

  // 3. Critical safety hazards (Exposed wiring / pole damage not resolved)
  const hazardRes = await pool.query(`
    SELECT COUNT(*)::int as count
    FROM reports
    WHERE category IN ('EXPOSED_WIRING', 'POLE_DAMAGE')
      AND status != 'RESOLVED';
  `);
  const criticalHazardsCount = parseInt(hazardRes.rows[0]?.count || '0', 10);

  // 4. Average resolution time in hours
  const resolutionRes = await pool.query(`
    SELECT AVG(EXTRACT(EPOCH FROM (resolved_at - created_at)) / 3600)::numeric as avg_hours
    FROM reports
    WHERE status = 'RESOLVED' AND resolved_at IS NOT NULL;
  `);
  const rawAvg = resolutionRes.rows[0]?.avg_hours;
  const avgResolutionTimeHours =
    rawAvg !== null && rawAvg !== undefined ? parseFloat(parseFloat(rawAvg).toFixed(1)) : null;

  // 5. 7-Day activity trend
  const trendRes = await pool.query(`
    SELECT 
      to_char(d.day, 'YYYY-MM-DD') as date,
      COALESCE(COUNT(r_sub.id), 0)::int as submitted,
      COALESCE(COUNT(r_res.id), 0)::int as resolved
    FROM generate_series(CURRENT_DATE - INTERVAL '6 days', CURRENT_DATE, '1 day'::interval) d(day)
    LEFT JOIN reports r_sub ON date_trunc('day', r_sub.created_at) = d.day
    LEFT JOIN reports r_res ON date_trunc('day', r_res.resolved_at) = d.day
    GROUP BY d.day
    ORDER BY d.day ASC;
  `);

  const weeklyActivity = trendRes.rows.map((r) => ({
    date: r.date,
    submitted: parseInt(r.submitted, 10),
    resolved: parseInt(r.resolved, 10),
  }));

  const pendingTriageCount =
    statusCounts[ReportStatus.SUBMITTED] +
    statusCounts[ReportStatus.AI_REVIEW] +
    statusCounts[ReportStatus.PENDING_VERIFICATION];

  const activeRepairsCount =
    statusCounts[ReportStatus.VERIFIED] +
    statusCounts[ReportStatus.IN_PROGRESS];

  const resolvedCount = statusCounts[ReportStatus.RESOLVED];

  return {
    totalReports,
    statusCounts,
    categoryCounts,
    pendingTriageCount,
    activeRepairsCount,
    resolvedCount,
    criticalHazardsCount,
    avgResolutionTimeHours,
    weeklyActivity,
  };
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

    // Enforce Phase 5 Repair Approval Gate: legacy status update cannot resolve a report with an active work order
    if (newStatus === ReportStatus.RESOLVED) {
      const activeWo = await client.query(
        `SELECT id, work_order_code, status FROM work_orders WHERE report_id = $1 AND status NOT IN ('CANCELLED', 'COMPLETED')`,
        [reportId]
      );
      if ((activeWo.rowCount ?? 0) > 0) {
        throw new ReportError(
          409,
          'WORK_ORDER_APPROVAL_REQUIRED',
          `Complaint cannot bypass repair verification while Work Order ${activeWo.rows[0].work_order_code} (${activeWo.rows[0].status}) is active. Use the Admin Repair Review Queue.`
        );
      }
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
    await client.query(updateQuery, [newStatus, reportId]);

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

    try {
      let notifTitle = 'Complaint Status Updated';
      let notifType: NotificationType = 'SYSTEM';
      if (newStatus === ReportStatus.VERIFIED) {
        notifTitle = 'Complaint Verified';
        notifType = 'VERIFIED';
      } else if (newStatus === ReportStatus.IN_PROGRESS) {
        notifTitle = 'Maintenance Assigned';
        notifType = 'IN_PROGRESS';
      } else if (newStatus === ReportStatus.REJECTED) {
        notifTitle = 'Complaint Rejected';
        notifType = 'REJECTED';
      } else if (newStatus === ReportStatus.DUPLICATE) {
        notifTitle = 'Complaint Marked Duplicate';
        notifType = 'DUPLICATE';
      }

      await createNotification(
        currentReport.user_id,
        reportId,
        notifTitle,
        `Complaint #${currentReport.report_code}: ${input.remarks.trim()}`,
        notifType
      );
    } catch (_e) {
      // Non-blocking notification
    }

    // Fetch refreshed report with complete history
    return await getReportById(reportId, adminUser);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Administrative API: Mark report RESOLVED with required remarks and optional repair evidence
 */
export async function resolveReportAdmin(
  reportId: string,
  adminUser: User,
  input: ResolveReportInput
): Promise<Report> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Lock and inspect current report
    const reportRes = await client.query(
      `SELECT * FROM reports WHERE id = $1 FOR UPDATE;`,
      [reportId]
    );

    if (reportRes.rows.length === 0) {
      throw new ReportError(404, 'REPORT_NOT_FOUND', 'Report not found.');
    }

    const currentReport = reportRes.rows[0];
    const currentStatus = currentReport.status as ReportStatus;

    if (!isAllowedStatusTransition(currentStatus, ReportStatus.RESOLVED)) {
      const allowedNext = ALLOWED_STATUS_TRANSITIONS[currentStatus] || [];
      throw new ReportError(
        400,
        'INVALID_STATUS_TRANSITION',
        `Transition from '${currentStatus}' to 'RESOLVED' is not permitted. Permitted transitions from '${currentStatus}': [${allowedNext.join(', ')}]`
      );
    }

    // Enforce Phase 5 Repair Approval Gate: legacy resolution endpoint cannot bypass active work orders
    const activeWoRes = await client.query(
      `SELECT id, work_order_code, status FROM work_orders WHERE report_id = $1 AND status NOT IN ('CANCELLED', 'COMPLETED')`,
      [reportId]
    );
    if ((activeWoRes.rowCount ?? 0) > 0) {
      throw new ReportError(
        409,
        'WORK_ORDER_APPROVAL_REQUIRED',
        `Active Work Order ${activeWoRes.rows[0].work_order_code} (${activeWoRes.rows[0].status}) must be verified via the Repair Approval Gate before resolving this complaint.`
      );
    }

    let repairEvidenceId: string | null = null;

    // 2. If repair evidence provided, validate and attach
    if (input.repairEvidenceId) {
      const evidenceRes = await client.query(
        `SELECT * FROM evidence_uploads WHERE id = $1 FOR UPDATE;`,
        [input.repairEvidenceId]
      );

      if (evidenceRes.rows.length === 0) {
        throw new ReportError(
          404,
          'EVIDENCE_NOT_FOUND',
          'Referenced repair evidence upload does not exist.'
        );
      }

      const evidence = evidenceRes.rows[0];
      repairEvidenceId = evidence.id;

      // Insert into images table with REPAIR_EVIDENCE type
      await client.query(
        `
        INSERT INTO images (
          report_id, image_type, storage_path, file_size_bytes, mime_type, sha256_hash, metadata
        ) VALUES ($1, 'REPAIR_EVIDENCE', $2, $3, $4, $5, $6);
        `,
        [
          reportId,
          evidence.storage_path,
          evidence.file_size_bytes,
          evidence.mime_type,
          evidence.sha256_hash,
          JSON.stringify({
            evidenceId: evidence.id,
            resolvedBy: adminUser.id,
            clientCapturedAt: evidence.client_captured_at,
          }),
        ]
      );

      // Update evidence upload
      await client.query(
        `
        UPDATE evidence_uploads
        SET status = 'ATTACHED', report_id = $1, updated_at = NOW()
        WHERE id = $2;
        `,
        [reportId, evidence.id]
      );
    }

    // 3. Update report with resolved status and notes
    await client.query(
      `
      UPDATE reports
      SET 
        status = 'RESOLVED',
        resolved_at = NOW(),
        resolved_by = $1,
        resolution_notes = $2,
        repair_evidence_id = COALESCE($3, repair_evidence_id),
        updated_at = NOW()
      WHERE id = $4;
      `,
      [adminUser.id, input.remarks.trim(), repairEvidenceId, reportId]
    );

    // 4. Record status history entry
    await client.query(
      `
      INSERT INTO status_history (
        report_id, old_status, new_status, changed_by, remarks
      ) VALUES ($1, $2, 'RESOLVED', $3, $4);
      `,
      [
        reportId,
        currentStatus,
        adminUser.id,
        repairEvidenceId
          ? `${input.remarks.trim()} (Repair photographic evidence attached)`
          : input.remarks.trim(),
      ]
    );

    // 5. Record audit log
    await client.query(
      `
      INSERT INTO audit_logs (
        user_id, action, entity_type, entity_id, details
      ) VALUES ($1, 'RESOLVE_REPORT', 'REPORT', $2, $3);
      `,
      [
        adminUser.id,
        reportId,
        JSON.stringify({
          oldStatus: currentStatus,
          remarks: input.remarks.trim(),
          repairEvidenceId,
        }),
      ]
    );

    await client.query('COMMIT');

    try {
      await createNotification(
        currentReport.user_id,
        reportId,
        'Streetlight Repaired & Resolved',
        `Complaint #${currentReport.report_code} has been resolved: ${input.remarks.trim()}`,
        'RESOLVED'
      );
    } catch (_e) {
      // Non-blocking notification
    }

    // Return complete updated report
    return await getReportById(reportId, adminUser);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Retrieves dashboard counters and recent complaint telemetry for a resident
 */
export async function getResidentStats(userId: string): Promise<ResidentStats> {
  const countsRes = await pool.query(
    `SELECT
       COUNT(*)::int as total,
       COUNT(*) FILTER (WHERE status IN ('SUBMITTED', 'PENDING_VERIFICATION', 'AI_REVIEW', 'NEEDS_MORE_INFORMATION'))::int as pending,
       COUNT(*) FILTER (WHERE status IN ('VERIFIED', 'IN_PROGRESS'))::int as in_progress,
       COUNT(*) FILTER (WHERE status = 'RESOLVED')::int as solved
     FROM reports
     WHERE user_id = $1`,
    [userId]
  );

  const counts = countsRes.rows[0] || { total: 0, pending: 0, in_progress: 0, solved: 0 };

  const recentRes = await pool.query(
    `SELECT r.*, e.sha256_hash
     FROM reports r
     LEFT JOIN evidence_uploads e ON r.evidence_id = e.id
     WHERE r.user_id = $1
     ORDER BY r.created_at DESC
     LIMIT 5`,
    [userId]
  );

  const recentReports = recentRes.rows.map(formatReportRow);

  return {
    totalSubmitted: counts.total || 0,
    pendingCount: counts.pending || 0,
    inProgressCount: counts.in_progress || 0,
    solvedCount: counts.solved || 0,
    recentReports,
  };
}
