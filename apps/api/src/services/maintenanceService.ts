import { pool } from '../database/pool.js';
import {
  Technician,
  WorkOrder,
  CreateTechnicianInput,
  AssignWorkOrderInput,
  ComplaintPriority,
  WorkOrderStatus,
  ReportStatus,
} from '@streetlight-care/shared';
import { logAuditEvent } from './auditService.js';
import { createNotification } from './notificationService.js';

export async function listTechnicians(): Promise<Technician[]> {
  const query = `
    SELECT t.*,
      COUNT(w.id) FILTER (WHERE w.status IN ('ASSIGNED', 'IN_PROGRESS', 'AWAITING_VERIFICATION'))::int as active_work_orders_count
    FROM technicians t
    LEFT JOIN work_orders w ON t.id = w.technician_id
    GROUP BY t.id
    ORDER BY t.full_name ASC
  `;
  const res = await pool.query(query);
  return res.rows.map((r) => ({
    id: r.id,
    fullName: r.full_name,
    phone: r.phone,
    email: r.email,
    specialization: r.specialization,
    assignedZone: r.assigned_zone,
    isAvailable: r.is_available,
    activeWorkOrdersCount: r.active_work_orders_count || 0,
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at?.toISOString(),
  }));
}

export async function createTechnician(input: CreateTechnicianInput, adminUserId: string): Promise<Technician> {
  const res = await pool.query(
    `INSERT INTO technicians (full_name, phone, email, specialization, assigned_zone, is_available)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [input.fullName.trim(), input.phone.trim(), input.email?.trim().toLowerCase() || null, input.specialization, input.assignedZone, input.isAvailable]
  );
  const row = res.rows[0];

  await logAuditEvent(adminUserId, 'CREATE_TECHNICIAN', 'TECHNICIAN', row.id, { fullName: row.full_name });

  return {
    id: row.id,
    fullName: row.full_name,
    phone: row.phone,
    email: row.email,
    specialization: row.specialization,
    assignedZone: row.assigned_zone,
    isAvailable: row.is_available,
    activeWorkOrdersCount: 0,
    createdAt: row.created_at.toISOString(),
  };
}

export async function listWorkOrders(statusFilter?: WorkOrderStatus): Promise<WorkOrder[]> {
  let query = `
    SELECT w.*,
      r.report_code, r.category as fault_category, r.description as report_description,
      r.latitude, r.longitude, r.ward_village as locality,
      s.pole_number,
      t.full_name as technician_name, t.phone as technician_phone,
      u.full_name as assigned_by_name,
      e.sha256_hash as repair_sha256
    FROM work_orders w
    JOIN reports r ON w.report_id = r.id
    LEFT JOIN streetlights s ON r.streetlight_id = s.id
    LEFT JOIN technicians t ON w.technician_id = t.id
    LEFT JOIN users u ON w.assigned_by = u.id
    LEFT JOIN evidence_uploads e ON w.repair_evidence_id = e.id
  `;
  const params: any[] = [];
  if (statusFilter) {
    params.push(statusFilter);
    query += ` WHERE w.status = $1`;
  }
  query += ` ORDER BY w.created_at DESC`;

  const res = await pool.query(query, params);
  return res.rows.map((r) => ({
    id: r.id,
    workOrderCode: r.work_order_code,
    reportId: r.report_id,
    reportCode: r.report_code,
    faultCategory: r.fault_category,
    reportDescription: r.report_description,
    technicianId: r.technician_id,
    technicianName: r.technician_name,
    technicianPhone: r.technician_phone,
    assignedBy: r.assigned_by,
    assignedByName: r.assigned_by_name,
    priority: r.priority as ComplaintPriority,
    status: r.status as WorkOrderStatus,
    instructions: r.instructions,
    targetDate: r.target_date?.toISOString(),
    startedAt: r.started_at?.toISOString(),
    completedAt: r.completed_at?.toISOString(),
    completionNotes: r.completion_notes,
    repairEvidenceId: r.repair_evidence_id,
    repairImageUrl: r.repair_evidence_id ? `/api/v1/evidence/${r.repair_evidence_id}/image` : undefined,
    poleNumber: r.pole_number,
    locality: r.locality,
    latitude: r.latitude ? Number(r.latitude) : undefined,
    longitude: r.longitude ? Number(r.longitude) : undefined,
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at.toISOString(),
  }));
}

export async function assignWorkOrder(input: AssignWorkOrderInput, adminUserId: string): Promise<WorkOrder> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Check if report exists
    const repRes = await client.query('SELECT * FROM reports WHERE id = $1 FOR UPDATE', [input.reportId]);
    if (repRes.rowCount === 0) {
      const err = new Error('Report not found');
      (err as any).statusCode = 404;
      throw err;
    }
    const report = repRes.rows[0];

    // Check if technician exists
    const techCheck = await client.query('SELECT * FROM technicians WHERE id = $1', [input.technicianId]);
    if (techCheck.rowCount === 0) {
      const err = new Error('Technician not found');
      (err as any).statusCode = 404;
      throw err;
    }

    // Prevent duplicate active work orders for the same report
    const existingActive = await client.query(
      `SELECT * FROM work_orders WHERE report_id = $1 AND status IN ('ASSIGNED', 'IN_PROGRESS', 'AWAITING_VERIFICATION')`,
      [input.reportId]
    );
    if ((existingActive.rowCount ?? 0) > 0) {
      throw new Error('This complaint already has an active work order assigned to a technician.');
    }

    // Generate unique work order code
    const countRes = await client.query('SELECT COUNT(*)::int as total FROM work_orders');
    const orderIndex = (countRes.rows[0]?.total || 0) + 1;
    const workOrderCode = `WO-${new Date().getFullYear()}-${String(orderIndex).padStart(5, '0')}`;

    const insertRes = await client.query(
      `INSERT INTO work_orders (work_order_code, report_id, technician_id, assigned_by, priority, status, instructions, target_date)
       VALUES ($1, $2, $3, $4, $5, 'ASSIGNED', $6, $7)
       RETURNING *`,
      [
        workOrderCode,
        input.reportId,
        input.technicianId,
        adminUserId,
        input.priority,
        input.instructions || null,
        input.targetDate || null,
      ]
    );
    const newWo = insertRes.rows[0];

    // Transition report status to IN_PROGRESS if not already
    await client.query(
      `UPDATE reports SET status = 'IN_PROGRESS', priority = $1, target_resolution_at = $2, updated_at = NOW() WHERE id = $3`,
      [input.priority, input.targetDate || null, input.reportId]
    );

    // Record in status history
    await client.query(
      `INSERT INTO status_history (report_id, old_status, new_status, changed_by, remarks)
       VALUES ($1, $2, 'IN_PROGRESS', $3, $4)`,
      [input.reportId, report.status, adminUserId, `Assigned to maintenance technician via Work Order #${workOrderCode}`]
    );

    // Update linked streetlight status to IN_PROGRESS
    if (report.streetlight_id) {
      await client.query(`UPDATE streetlights SET verified_operational_status = 'DEFECTIVE' WHERE id = $1`, [report.streetlight_id]);
    }

    await client.query('COMMIT');

    // Notify resident
    try {
      await createNotification(
        report.user_id,
        report.id,
        'Maintenance Technician Assigned',
        `Complaint #${report.report_code} has been assigned to our maintenance crew. Work Order: ${workOrderCode}.`,
        'IN_PROGRESS'
      );
    } catch (_e) {}

    await logAuditEvent(adminUserId, 'ASSIGN_WORK_ORDER', 'WORK_ORDER', newWo.id, {
      reportId: input.reportId,
      technicianId: input.technicianId,
      workOrderCode,
    });

    const orders = await listWorkOrders();
    const created = orders.find((o) => o.id === newWo.id);
    return created!;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
