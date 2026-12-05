import { pool } from '../database/pool.js';
import {
  Technician,
  WorkOrder,
  WorkOrderUpdateLog,
  WorkOrderChecklist,
  TechnicianDashboardStats,
  CreateTechnicianInput,
  ProvisionTechnicianAccountInput,
  UpdateTechnicianStatusInput,
  AssignWorkOrderInput,
  ReassignWorkOrderInput,
  TechnicianAcceptWorkOrderInput,
  TechnicianStartRepairInput,
  TechnicianProgressUpdateInput,
  TechnicianSubmitCompletionInput,
  AdminReviewWorkOrderInput,
  ComplaintPriority,
  WorkOrderStatus,
  User,
  UserRole,
} from '@streetlight-care/shared';
import { hashPassword } from '../utils/security.js';
import { logAuditEvent } from './auditService.js';
import { createNotification } from './notificationService.js';

export class MaintenanceError extends Error {
  statusCode: number;
  code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'MaintenanceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

const DEFAULT_CHECKLIST: WorkOrderChecklist = {
  safetyIsolationChecked: false,
  fixtureInspected: false,
  wiringChecked: false,
  powerSupplyTested: false,
  lampReplacedOrRepaired: false,
  postRepairTestPassed: false,
};

function parseChecklist(raw: any): WorkOrderChecklist {
  const parsed = typeof raw === 'string' ? JSON.parse(raw || '{}') : raw || {};
  return { ...DEFAULT_CHECKLIST, ...parsed };
}

function formatWorkOrderRow(r: any): WorkOrder {
  return {
    id: r.id,
    workOrderCode: r.work_order_code,
    reportId: r.report_id,
    reportCode: r.report_code,
    faultCategory: r.fault_category,
    reportDescription: r.report_description,
    reportStatus: r.report_status,
    initialEvidenceId: r.initial_evidence_id || undefined,
    initialImageUrl: r.initial_evidence_id ? `/api/v1/evidence/${r.initial_evidence_id}/image` : undefined,
    technicianId: r.technician_id,
    technicianName: r.technician_name,
    technicianPhone: r.technician_phone,
    assignedBy: r.assigned_by,
    assignedByName: r.assigned_by_name,
    priority: r.priority as ComplaintPriority,
    status: r.status as WorkOrderStatus,
    instructions: r.instructions || undefined,
    targetDate: r.target_date ? new Date(r.target_date).toISOString() : undefined,
    acceptedAt: r.accepted_at ? new Date(r.accepted_at).toISOString() : undefined,
    startedAt: r.started_at ? new Date(r.started_at).toISOString() : undefined,
    completedAt: r.completed_at ? new Date(r.completed_at).toISOString() : undefined,
    completionNotes: r.completion_notes || undefined,
    delayReason: r.delay_reason || undefined,
    estimatedCompletionAt: r.estimated_completion_at ? new Date(r.estimated_completion_at).toISOString() : undefined,
    checklist: parseChecklist(r.checklist),
    adminReviewNotes: r.admin_review_notes || undefined,
    reviewedBy: r.reviewed_by || undefined,
    reviewedByName: r.reviewed_by_name || undefined,
    reviewedAt: r.reviewed_at ? new Date(r.reviewed_at).toISOString() : undefined,
    beforeEvidenceId: r.before_evidence_id || undefined,
    beforeImageUrl: r.before_evidence_id ? `/api/v1/evidence/${r.before_evidence_id}/image` : undefined,
    repairEvidenceId: r.repair_evidence_id || undefined,
    repairImageUrl: r.repair_evidence_id ? `/api/v1/evidence/${r.repair_evidence_id}/image` : undefined,
    poleNumber: r.pole_number || undefined,
    locality: r.locality || undefined,
    addressText: r.address_text || undefined,
    latitude: r.latitude !== null && r.latitude !== undefined ? Number(r.latitude) : undefined,
    longitude: r.longitude !== null && r.longitude !== undefined ? Number(r.longitude) : undefined,
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
  };
}

async function notifyAllAdmins(reportId: string, title: string, message: string, type: any) {
  try {
    const adminsRes = await pool.query(`SELECT id FROM users WHERE role = 'ADMIN' AND is_active = TRUE`);
    for (const adm of adminsRes.rows) {
      await createNotification(adm.id, reportId, title, message, type);
    }
  } catch (_e) {
    // Non-blocking notification
  }
}

async function notifyTechnicianByTechId(technicianId: string, reportId: string, title: string, message: string, type: any) {
  try {
    const res = await pool.query(
      `SELECT t.user_id FROM technicians t JOIN users u ON t.user_id = u.id WHERE t.id = $1 AND u.is_active = TRUE`,
      [technicianId]
    );
    if (res.rows[0]?.user_id) {
      await createNotification(res.rows[0].user_id, reportId, title, message, type);
    }
  } catch (_e) {
    // Non-blocking notification
  }
}

export async function listTechnicians(): Promise<Technician[]> {
  const query = `
    SELECT t.*,
      u.is_active AS account_active,
      COUNT(w.id) FILTER (WHERE w.status IN ('ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'DELAYED', 'AWAITING_VERIFICATION', 'RETURNED'))::int as active_work_orders_count,
      COUNT(w.id) FILTER (WHERE w.status = 'COMPLETED')::int as completed_work_orders_count
    FROM technicians t
    LEFT JOIN users u ON t.user_id = u.id
    LEFT JOIN work_orders w ON t.id = w.technician_id
    GROUP BY t.id, u.is_active
    ORDER BY t.full_name ASC
  `;
  const res = await pool.query(query);
  return res.rows.map((r) => ({
    id: r.id,
    userId: r.user_id || undefined,
    fullName: r.full_name,
    phone: r.phone,
    email: r.email || undefined,
    specialization: r.specialization,
    qualification: r.qualification || 'CERTIFIED_ELECTRICIAN',
    safetyCertified: r.safety_certified ?? true,
    assignedZone: r.assigned_zone,
    isAvailable: r.is_available,
    hasPortalAccount: Boolean(r.user_id),
    accountActive: r.user_id ? Boolean(r.account_active) : undefined,
    activeWorkOrdersCount: r.active_work_orders_count || 0,
    completedWorkOrdersCount: r.completed_work_orders_count || 0,
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at?.toISOString(),
  }));
}

export async function createTechnician(input: CreateTechnicianInput, adminUserId: string): Promise<Technician> {
  const res = await pool.query(
    `INSERT INTO technicians (full_name, phone, email, specialization, qualification, safety_certified, assigned_zone, is_available)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [
      input.fullName.trim(),
      input.phone.trim(),
      input.email?.trim().toLowerCase() || null,
      input.specialization,
      input.qualification || 'CERTIFIED_ELECTRICIAN',
      input.safetyCertified ?? true,
      input.assignedZone,
      input.isAvailable,
    ]
  );
  const row = res.rows[0];

  await logAuditEvent(adminUserId, 'CREATE_TECHNICIAN', 'TECHNICIAN', row.id, {
    fullName: row.full_name,
    qualification: row.qualification,
    safetyCertified: row.safety_certified,
  });

  return {
    id: row.id,
    userId: row.user_id || undefined,
    fullName: row.full_name,
    phone: row.phone,
    email: row.email || undefined,
    specialization: row.specialization,
    qualification: row.qualification,
    safetyCertified: row.safety_certified,
    assignedZone: row.assigned_zone,
    isAvailable: row.is_available,
    hasPortalAccount: false,
    activeWorkOrdersCount: 0,
    completedWorkOrdersCount: 0,
    createdAt: row.created_at.toISOString(),
  };
}

export async function provisionTechnicianAccount(
  technicianId: string,
  input: ProvisionTechnicianAccountInput,
  adminUserId: string
): Promise<Technician> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const techRes = await client.query('SELECT * FROM technicians WHERE id = $1 FOR UPDATE', [technicianId]);
    if (techRes.rowCount === 0) {
      throw new MaintenanceError(404, 'TECHNICIAN_NOT_FOUND', 'Technician profile not found.');
    }
    const tech = techRes.rows[0];

    const normalizedEmail = input.email.trim().toLowerCase();
    const passwordHash = await hashPassword(input.password);

    let linkedUserId = tech.user_id as string | null;

    const existingUser = await client.query('SELECT * FROM users WHERE email = $1', [normalizedEmail]);
    if ((existingUser.rowCount ?? 0) > 0) {
      const eu = existingUser.rows[0];
      if (linkedUserId && eu.id !== linkedUserId) {
        throw new MaintenanceError(409, 'EMAIL_IN_USE', 'Email belongs to another account.');
      }
      if (!linkedUserId && eu.role !== UserRole.TECHNICIAN) {
        throw new MaintenanceError(409, 'ROLE_CONFLICT', 'Cannot overwrite a resident or administrator account.');
      }
      await client.query(
        `UPDATE users SET password_hash = $1, full_name = $2, phone = $3, is_active = $4, role = 'TECHNICIAN', updated_at = NOW() WHERE id = $5`,
        [passwordHash, tech.full_name, tech.phone, input.isActive, eu.id]
      );
      linkedUserId = eu.id;
    } else if (linkedUserId) {
      await client.query(
        `UPDATE users SET email = $1, password_hash = $2, is_active = $3, updated_at = NOW() WHERE id = $4`,
        [normalizedEmail, passwordHash, input.isActive, linkedUserId]
      );
    } else {
      const userInsert = await client.query(
        `INSERT INTO users (email, password_hash, full_name, phone, role, is_active)
         VALUES ($1, $2, $3, $4, 'TECHNICIAN', $5)
         RETURNING id`,
        [normalizedEmail, passwordHash, tech.full_name, tech.phone, input.isActive]
      );
      linkedUserId = userInsert.rows[0].id;
    }

    await client.query(
      `UPDATE technicians SET user_id = $1, email = $2, updated_at = NOW() WHERE id = $3`,
      [linkedUserId, normalizedEmail, technicianId]
    );

    await client.query('COMMIT');

    await logAuditEvent(adminUserId, 'PROVISION_TECHNICIAN_ACCOUNT', 'TECHNICIAN', technicianId, {
      userId: linkedUserId,
      email: normalizedEmail,
      isActive: input.isActive,
    });

    const list = await listTechnicians();
    return list.find((t) => t.id === technicianId)!;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function updateTechnicianStatus(
  technicianId: string,
  input: UpdateTechnicianStatusInput,
  adminUserId: string
): Promise<Technician> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const techRes = await client.query('SELECT * FROM technicians WHERE id = $1 FOR UPDATE', [technicianId]);
    if (techRes.rowCount === 0) {
      throw new MaintenanceError(404, 'TECHNICIAN_NOT_FOUND', 'Technician not found.');
    }
    const tech = techRes.rows[0];

    const isAvailable = input.isAvailable !== undefined ? input.isAvailable : tech.is_available;
    const safetyCertified = input.safetyCertified !== undefined ? input.safetyCertified : tech.safety_certified;

    await client.query(
      `UPDATE technicians SET is_available = $1, safety_certified = $2, updated_at = NOW() WHERE id = $3`,
      [isAvailable, safetyCertified, technicianId]
    );

    if (input.isActive !== undefined && tech.user_id) {
      await client.query(`UPDATE users SET is_active = $1, updated_at = NOW() WHERE id = $2`, [
        input.isActive,
        tech.user_id,
      ]);
      if (!input.isActive) {
        await client.query(`UPDATE sessions SET is_revoked = TRUE WHERE user_id = $1`, [tech.user_id]);
      }
    }

    await client.query('COMMIT');

    await logAuditEvent(adminUserId, 'UPDATE_TECHNICIAN_STATUS', 'TECHNICIAN', technicianId, input);

    const list = await listTechnicians();
    return list.find((t) => t.id === technicianId)!;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

const WORK_ORDER_SELECT_BASE = `
  SELECT w.*,
    r.report_code, r.category as fault_category, r.description as report_description,
    r.status as report_status, r.evidence_id as initial_evidence_id,
    r.latitude, r.longitude, r.ward_village as locality, r.address_text,
    s.pole_number,
    t.full_name as technician_name, t.phone as technician_phone,
    u.full_name as assigned_by_name,
    ru.full_name as reviewed_by_name
  FROM work_orders w
  JOIN reports r ON w.report_id = r.id
  LEFT JOIN streetlights s ON r.streetlight_id = s.id
  LEFT JOIN technicians t ON w.technician_id = t.id
  LEFT JOIN users u ON w.assigned_by = u.id
  LEFT JOIN users ru ON w.reviewed_by = ru.id
`;

export async function listWorkOrders(statusFilter?: WorkOrderStatus): Promise<WorkOrder[]> {
  let query = WORK_ORDER_SELECT_BASE;
  const params: any[] = [];
  if (statusFilter) {
    params.push(statusFilter);
    query += ` WHERE w.status = $1`;
  }
  query += ` ORDER BY w.created_at DESC`;

  const res = await pool.query(query, params);
  return res.rows.map(formatWorkOrderRow);
}

export async function getWorkOrderById(workOrderId: string, actor: User): Promise<WorkOrder> {
  const res = await pool.query(`${WORK_ORDER_SELECT_BASE} WHERE w.id = $1`, [workOrderId]);
  if (res.rowCount === 0) {
    throw new MaintenanceError(404, 'WORK_ORDER_NOT_FOUND', 'Work order not found.');
  }

  const row = res.rows[0];

  if (actor.role === UserRole.TECHNICIAN) {
    const techRes = await pool.query('SELECT id FROM technicians WHERE user_id = $1', [actor.id]);
    const myTechId = techRes.rows[0]?.id;
    if (!myTechId || row.technician_id !== myTechId) {
      throw new MaintenanceError(403, 'FORBIDDEN', 'Access denied: Work order is not assigned to your technician account.');
    }
  } else if (actor.role !== UserRole.ADMIN) {
    throw new MaintenanceError(403, 'FORBIDDEN', 'Access denied.');
  }

  const updatesRes = await pool.query(
    `SELECT wu.*, u.full_name AS actor_name
     FROM work_order_updates wu
     LEFT JOIN users u ON wu.actor_id = u.id
     WHERE wu.work_order_id = $1
     ORDER BY wu.created_at ASC`,
    [workOrderId]
  );

  const wo = formatWorkOrderRow(row);
  wo.updates = updatesRes.rows.map((u) => ({
    id: u.id,
    workOrderId: u.work_order_id,
    actorId: u.actor_id || undefined,
    actorName: u.actor_name || 'System',
    actionType: u.action_type,
    previousStatus: u.previous_status || undefined,
    newStatus: u.new_status || undefined,
    notes: u.notes || undefined,
    delayReason: u.delay_reason || undefined,
    checklist: parseChecklist(u.checklist),
    createdAt: new Date(u.created_at).toISOString(),
  }));

  return wo;
}

export async function assignWorkOrder(input: AssignWorkOrderInput, adminUserId: string): Promise<WorkOrder> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Lock and inspect report
    const repRes = await client.query('SELECT * FROM reports WHERE id = $1 FOR UPDATE', [input.reportId]);
    if (repRes.rowCount === 0) {
      throw new MaintenanceError(404, 'REPORT_NOT_FOUND', 'Report not found');
    }
    const report = repRes.rows[0];

    // Verify technician exists and is safety-certified
    const techCheck = await client.query('SELECT * FROM technicians WHERE id = $1', [input.technicianId]);
    if (techCheck.rowCount === 0) {
      throw new MaintenanceError(404, 'TECHNICIAN_NOT_FOUND', 'Technician not found');
    }
    const tech = techCheck.rows[0];
    if (tech.safety_certified === false) {
      throw new MaintenanceError(400, 'UNQUALIFIED_PERSONNEL', 'Only safety-certified maintenance personnel can be assigned electrical work.');
    }

    // Prevent duplicate active work orders for the same report
    const existingActive = await client.query(
      `SELECT id FROM work_orders WHERE report_id = $1 AND status IN ('ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'DELAYED', 'AWAITING_VERIFICATION', 'RETURNED')`,
      [input.reportId]
    );
    if ((existingActive.rowCount ?? 0) > 0) {
      throw new MaintenanceError(400, 'DUPLICATE_ACTIVE_WORK_ORDER', 'This complaint already has an active work order assigned to a technician.');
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

    await client.query(
      `INSERT INTO work_order_updates (work_order_id, actor_id, action_type, previous_status, new_status, notes)
       VALUES ($1, $2, 'ASSIGNED', NULL, 'ASSIGNED', $3)`,
      [newWo.id, adminUserId, input.instructions || `Assigned to ${tech.full_name}`]
    );

    // Transition report status to IN_PROGRESS
    await client.query(
      `UPDATE reports SET status = 'IN_PROGRESS', priority = $1, target_resolution_at = $2, updated_at = NOW() WHERE id = $3`,
      [input.priority, input.targetDate || null, input.reportId]
    );

    await client.query(
      `INSERT INTO status_history (report_id, old_status, new_status, changed_by, remarks)
       VALUES ($1, $2, 'IN_PROGRESS', $3, $4)`,
      [input.reportId, report.status, adminUserId, `Assigned to maintenance technician via Work Order #${workOrderCode}`]
    );

    if (report.streetlight_id) {
      await client.query(`UPDATE streetlights SET verified_operational_status = 'DEFECTIVE' WHERE id = $1`, [report.streetlight_id]);
    }

    await client.query('COMMIT');

    // Notify resident and technician
    try {
      await createNotification(
        report.user_id,
        report.id,
        'Maintenance Technician Assigned',
        `Complaint #${report.report_code} has been assigned to our maintenance crew. Work Order: ${workOrderCode}.`,
        'IN_PROGRESS'
      );
    } catch (_e) {}

    await notifyTechnicianByTechId(
      input.technicianId,
      report.id,
      `New Work Order Assigned (${workOrderCode})`,
      `Priority ${input.priority} repair assigned for #${report.report_code}.`,
      'WORK_ORDER_ASSIGNED'
    );

    await logAuditEvent(adminUserId, 'ASSIGN_WORK_ORDER', 'WORK_ORDER', newWo.id, {
      reportId: input.reportId,
      technicianId: input.technicianId,
      workOrderCode,
    });

    const orders = await listWorkOrders();
    return orders.find((o) => o.id === newWo.id)!;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function getTechnicianRowForUser(userId: string) {
  const res = await pool.query('SELECT * FROM technicians WHERE user_id = $1', [userId]);
  if (res.rowCount === 0) {
    throw new MaintenanceError(403, 'TECHNICIAN_PROFILE_REQUIRED', 'No technician profile is linked to this user account.');
  }
  return res.rows[0];
}

export async function getTechnicianDashboardStats(userId: string): Promise<TechnicianDashboardStats> {
  const tech = await getTechnicianRowForUser(userId);
  const res = await pool.query(
    `SELECT
       COUNT(*)::int AS total_assigned,
       COUNT(*) FILTER (WHERE status = 'ASSIGNED')::int AS pending_acceptance,
       COUNT(*) FILTER (WHERE status IN ('ACCEPTED', 'IN_PROGRESS'))::int AS in_progress,
       COUNT(*) FILTER (WHERE status = 'DELAYED')::int AS delayed,
       COUNT(*) FILTER (WHERE status = 'AWAITING_VERIFICATION')::int AS awaiting_verification,
       COUNT(*) FILTER (WHERE status = 'COMPLETED')::int AS completed,
       COUNT(*) FILTER (WHERE status = 'RETURNED')::int AS returned
     FROM work_orders
     WHERE technician_id = $1`,
    [tech.id]
  );
  const row = res.rows[0] || {};
  return {
    totalAssigned: row.total_assigned || 0,
    pendingAcceptance: row.pending_acceptance || 0,
    inProgress: row.in_progress || 0,
    delayed: row.delayed || 0,
    awaitingVerification: row.awaiting_verification || 0,
    completed: row.completed || 0,
    returned: row.returned || 0,
  };
}

export async function listTechnicianWorkOrders(
  userId: string,
  filters: { status?: string; priority?: string; search?: string } = {}
): Promise<WorkOrder[]> {
  const tech = await getTechnicianRowForUser(userId);
  const params: any[] = [tech.id];
  const where: string[] = ['w.technician_id = $1'];

  if (filters.status && filters.status !== 'ALL') {
    params.push(filters.status);
    where.push(`w.status = $${params.length}`);
  }
  if (filters.priority && filters.priority !== 'ALL') {
    params.push(filters.priority);
    where.push(`w.priority = $${params.length}`);
  }
  if (filters.search && filters.search.trim()) {
    params.push(`%${filters.search.trim()}%`);
    where.push(
      `(w.work_order_code ILIKE $${params.length} OR r.report_code ILIKE $${params.length} OR COALESCE(s.pole_number, '') ILIKE $${params.length} OR COALESCE(r.ward_village, '') ILIKE $${params.length})`
    );
  }

  const query = `${WORK_ORDER_SELECT_BASE} WHERE ${where.join(' AND ')} ORDER BY
    CASE w.priority WHEN 'CRITICAL' THEN 1 WHEN 'HIGH' THEN 2 WHEN 'MEDIUM' THEN 3 ELSE 4 END,
    w.created_at DESC`;

  const res = await pool.query(query, params);
  return res.rows.map(formatWorkOrderRow);
}

async function lockOwnedWorkOrder(client: any, workOrderId: string, userId: string) {
  const techRes = await client.query('SELECT * FROM technicians WHERE user_id = $1', [userId]);
  if (techRes.rowCount === 0) {
    throw new MaintenanceError(403, 'TECHNICIAN_PROFILE_REQUIRED', 'No technician profile linked to your account.');
  }
  const tech = techRes.rows[0];
  if (tech.safety_certified === false) {
    throw new MaintenanceError(403, 'UNQUALIFIED_PERSONNEL', 'Technician safety certification is inactive.');
  }

  const woRes = await client.query('SELECT * FROM work_orders WHERE id = $1 FOR UPDATE', [workOrderId]);
  if (woRes.rowCount === 0) {
    throw new MaintenanceError(404, 'WORK_ORDER_NOT_FOUND', 'Work order not found.');
  }
  const wo = woRes.rows[0];
  if (wo.technician_id !== tech.id) {
    throw new MaintenanceError(403, 'FORBIDDEN', 'You can only update work orders assigned to your own profile.');
  }
  return { wo, tech };
}

export async function acceptWorkOrder(workOrderId: string, user: User, input: TechnicianAcceptWorkOrderInput): Promise<WorkOrder> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { wo, tech } = await lockOwnedWorkOrder(client, workOrderId, user.id);

    if (!['ASSIGNED', 'RETURNED'].includes(wo.status)) {
      throw new MaintenanceError(400, 'INVALID_TRANSITION', `Cannot accept work order in status ${wo.status}.`);
    }

    await client.query(
      `UPDATE work_orders SET status = 'ACCEPTED', accepted_at = COALESCE(accepted_at, NOW()), updated_at = NOW() WHERE id = $1`,
      [workOrderId]
    );
    await client.query(
      `INSERT INTO work_order_updates (work_order_id, actor_id, action_type, previous_status, new_status, notes)
       VALUES ($1, $2, 'ACCEPTED', $3, 'ACCEPTED', $4)`,
      [workOrderId, user.id, wo.status, input.notes?.trim() || 'Assignment accepted by field technician']
    );

    await client.query('COMMIT');

    await notifyAllAdmins(
      wo.report_id,
      `Work Order ${wo.work_order_code} Accepted`,
      `${tech.full_name} accepted assignment ${wo.work_order_code}.`,
      'WORK_ORDER_ACCEPTED'
    );
    await logAuditEvent(user.id, 'TECHNICIAN_ACCEPT_WORK_ORDER', 'WORK_ORDER', workOrderId, {
      workOrderCode: wo.work_order_code,
    });

    return await getWorkOrderById(workOrderId, user);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function startRepairWorkOrder(workOrderId: string, user: User, input: TechnicianStartRepairInput): Promise<WorkOrder> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { wo, tech } = await lockOwnedWorkOrder(client, workOrderId, user.id);

    if (!['ASSIGNED', 'ACCEPTED', 'RETURNED', 'DELAYED'].includes(wo.status)) {
      throw new MaintenanceError(400, 'INVALID_TRANSITION', `Cannot start repair in status ${wo.status}.`);
    }

    if (input.beforeEvidenceId) {
      const evCheck = await client.query('SELECT * FROM evidence_uploads WHERE id = $1 FOR UPDATE', [input.beforeEvidenceId]);
      if (evCheck.rowCount === 0) {
        throw new MaintenanceError(404, 'EVIDENCE_NOT_FOUND', 'Before-repair evidence upload not found.');
      }
      const ev = evCheck.rows[0];
      if (ev.user_id !== user.id) {
        throw new MaintenanceError(403, 'EVIDENCE_NOT_OWNED', 'Cannot attach evidence uploaded by another user.');
      }
      if (ev.report_id && ev.report_id !== wo.report_id) {
        throw new MaintenanceError(409, 'EVIDENCE_ALREADY_ATTACHED', 'Evidence belongs to another complaint.');
      }
      await client.query(`UPDATE evidence_uploads SET status = 'ATTACHED', report_id = $1, updated_at = NOW() WHERE id = $2`, [
        wo.report_id,
        input.beforeEvidenceId,
      ]);
    }

    await client.query(
      `UPDATE work_orders
       SET status = 'IN_PROGRESS',
           accepted_at = COALESCE(accepted_at, NOW()),
           started_at = COALESCE(started_at, NOW()),
           before_evidence_id = COALESCE($1, before_evidence_id),
           updated_at = NOW()
       WHERE id = $2`,
      [input.beforeEvidenceId || null, workOrderId]
    );

    await client.query(
      `INSERT INTO work_order_updates (work_order_id, actor_id, action_type, previous_status, new_status, notes)
       VALUES ($1, $2, 'STARTED', $3, 'IN_PROGRESS', $4)`,
      [workOrderId, user.id, wo.status, input.notes?.trim() || 'Field technician commenced on-site repair']
    );

    const repRes = await client.query('SELECT user_id, report_code FROM reports WHERE id = $1', [wo.report_id]);
    const rep = repRes.rows[0];

    await client.query('COMMIT');

    await notifyAllAdmins(
      wo.report_id,
      `Repair Started (${wo.work_order_code})`,
      `${tech.full_name} started on-site repair for #${rep.report_code}.`,
      'IN_PROGRESS'
    );
    try {
      await createNotification(
        rep.user_id,
        wo.report_id,
        'On-Site Repair Started',
        `Field technician ${tech.full_name} has started on-site work for #${rep.report_code} (${wo.work_order_code}).`,
        'IN_PROGRESS'
      );
    } catch (_e) {}

    await logAuditEvent(user.id, 'TECHNICIAN_START_REPAIR', 'WORK_ORDER', workOrderId, {
      workOrderCode: wo.work_order_code,
      beforeEvidenceId: input.beforeEvidenceId,
    });

    return await getWorkOrderById(workOrderId, user);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function updateWorkOrderProgress(
  workOrderId: string,
  user: User,
  input: TechnicianProgressUpdateInput
): Promise<WorkOrder> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { wo, tech } = await lockOwnedWorkOrder(client, workOrderId, user.id);

    if (!['ACCEPTED', 'IN_PROGRESS', 'DELAYED', 'RETURNED'].includes(wo.status)) {
      throw new MaintenanceError(400, 'INVALID_TRANSITION', `Cannot update progress while work order is ${wo.status}.`);
    }

    if (input.isDelayed && (!input.delayReason || input.delayReason.trim().length < 3)) {
      throw new MaintenanceError(400, 'DELAY_REASON_REQUIRED', 'A clear delay reason is required when reporting a delay.');
    }

    if (input.beforeEvidenceId) {
      const evCheck = await client.query('SELECT id FROM evidence_uploads WHERE id = $1', [input.beforeEvidenceId]);
      if (evCheck.rowCount === 0) {
        throw new MaintenanceError(404, 'EVIDENCE_NOT_FOUND', 'Before-repair evidence upload not found.');
      }
      await client.query(`UPDATE evidence_uploads SET status = 'ATTACHED', report_id = $1, updated_at = NOW() WHERE id = $2`, [
        wo.report_id,
        input.beforeEvidenceId,
      ]);
    }

    const mergedChecklist = {
      ...parseChecklist(wo.checklist),
      ...(input.checklist || {}),
    };
    const nextStatus = input.isDelayed ? WorkOrderStatus.DELAYED : WorkOrderStatus.IN_PROGRESS;
    const actionType = input.isDelayed ? 'DELAY_REPORTED' : 'PROGRESS';

    await client.query(
      `UPDATE work_orders
       SET status = $1,
           checklist = $2,
           delay_reason = COALESCE($3, delay_reason),
           estimated_completion_at = COALESCE($4, estimated_completion_at),
           before_evidence_id = COALESCE($5, before_evidence_id),
           started_at = COALESCE(started_at, NOW()),
           updated_at = NOW()
       WHERE id = $6`,
      [
        nextStatus,
        JSON.stringify(mergedChecklist),
        input.isDelayed ? input.delayReason!.trim() : null,
        input.estimatedCompletionAt || null,
        input.beforeEvidenceId || null,
        workOrderId,
      ]
    );

    await client.query(
      `INSERT INTO work_order_updates (work_order_id, actor_id, action_type, previous_status, new_status, notes, delay_reason, checklist)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        workOrderId,
        user.id,
        actionType,
        wo.status,
        nextStatus,
        input.notes.trim(),
        input.isDelayed ? input.delayReason!.trim() : null,
        JSON.stringify(mergedChecklist),
      ]
    );

    const repRes = await client.query('SELECT user_id, report_code FROM reports WHERE id = $1', [wo.report_id]);
    const rep = repRes.rows[0];

    await client.query('COMMIT');

    if (input.isDelayed) {
      await notifyAllAdmins(
        wo.report_id,
        `Maintenance Delayed (${wo.work_order_code})`,
        `${tech.full_name} reported a delay on #${rep.report_code}: ${input.delayReason!.trim()}`,
        'WORK_ORDER_DELAYED'
      );
      try {
        await createNotification(
          rep.user_id,
          wo.report_id,
          'Repair Schedule Update',
          `Work order ${wo.work_order_code} for #${rep.report_code} experienced a field delay: ${input.delayReason!.trim()}`,
          'WORK_ORDER_DELAYED'
        );
      } catch (_e) {}
    }

    await logAuditEvent(user.id, input.isDelayed ? 'TECHNICIAN_REPORT_DELAY' : 'TECHNICIAN_PROGRESS_UPDATE', 'WORK_ORDER', workOrderId, {
      workOrderCode: wo.work_order_code,
      isDelayed: input.isDelayed,
    });

    return await getWorkOrderById(workOrderId, user);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function submitWorkOrderCompletion(
  workOrderId: string,
  user: User,
  input: TechnicianSubmitCompletionInput
): Promise<WorkOrder> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { wo, tech } = await lockOwnedWorkOrder(client, workOrderId, user.id);

    if (!['ACCEPTED', 'IN_PROGRESS', 'DELAYED', 'RETURNED'].includes(wo.status)) {
      throw new MaintenanceError(400, 'INVALID_TRANSITION', `Cannot submit repair completion from status ${wo.status}.`);
    }

    // Safety check: critical checklist items must be completed
    if (!input.checklist.safetyIsolationChecked || !input.checklist.postRepairTestPassed) {
      throw new MaintenanceError(
        400,
        'INCOMPLETE_SAFETY_CHECKLIST',
        'Safety isolation check and post-repair load test must be confirmed before submitting completion.'
      );
    }

    // Validate after-repair evidence exists, belongs to technician, and is not attached to another report
    const afterEvRes = await client.query('SELECT * FROM evidence_uploads WHERE id = $1 FOR UPDATE', [input.afterEvidenceId]);
    if (afterEvRes.rowCount === 0) {
      throw new MaintenanceError(404, 'EVIDENCE_NOT_FOUND', 'After-repair photographic evidence upload does not exist.');
    }
    const afterEv = afterEvRes.rows[0];
    if (afterEv.user_id !== user.id) {
      throw new MaintenanceError(403, 'EVIDENCE_NOT_OWNED', 'Cannot submit evidence uploaded by another user.');
    }
    if (afterEv.report_id && afterEv.report_id !== wo.report_id) {
      throw new MaintenanceError(409, 'EVIDENCE_ALREADY_ATTACHED', 'After-repair evidence is already attached to a different complaint.');
    }
    await client.query(`UPDATE evidence_uploads SET status = 'ATTACHED', report_id = $1, updated_at = NOW() WHERE id = $2`, [
      wo.report_id,
      input.afterEvidenceId,
    ]);

    if (input.beforeEvidenceId) {
      const beforeEvRes = await client.query('SELECT * FROM evidence_uploads WHERE id = $1 FOR UPDATE', [input.beforeEvidenceId]);
      if ((beforeEvRes.rowCount ?? 0) > 0) {
        const beforeEv = beforeEvRes.rows[0];
        if (beforeEv.user_id !== user.id) {
          throw new MaintenanceError(403, 'EVIDENCE_NOT_OWNED', 'Cannot attach before-repair evidence uploaded by another user.');
        }
        if (beforeEv.report_id && beforeEv.report_id !== wo.report_id) {
          throw new MaintenanceError(409, 'EVIDENCE_ALREADY_ATTACHED', 'Before-repair evidence is already attached to a different complaint.');
        }
        await client.query(`UPDATE evidence_uploads SET status = 'ATTACHED', report_id = $1, updated_at = NOW() WHERE id = $2`, [
          wo.report_id,
          input.beforeEvidenceId,
        ]);
      }
    }

    // IMPORTANT SAFETY INVARIANT:
    // Technician submission moves work order ONLY to AWAITING_VERIFICATION (never COMPLETED),
    // and keeps report status as IN_PROGRESS until Administrator approves.
    await client.query(
      `UPDATE work_orders
       SET status = 'AWAITING_VERIFICATION',
           completion_notes = $1,
           repair_evidence_id = $2,
           before_evidence_id = COALESCE($3, before_evidence_id),
           checklist = $4,
           started_at = COALESCE(started_at, NOW()),
           updated_at = NOW()
       WHERE id = $5`,
      [
        input.completionNotes.trim(),
        input.afterEvidenceId,
        input.beforeEvidenceId || null,
        JSON.stringify(input.checklist),
        workOrderId,
      ]
    );

    await client.query(
      `INSERT INTO work_order_updates (work_order_id, actor_id, action_type, previous_status, new_status, notes, checklist)
       VALUES ($1, $2, 'SUBMITTED_FOR_REVIEW', $3, 'AWAITING_VERIFICATION', $4, $5)`,
      [workOrderId, user.id, wo.status, input.completionNotes.trim(), JSON.stringify(input.checklist)]
    );

    const repRes = await client.query('SELECT report_code FROM reports WHERE id = $1', [wo.report_id]);
    const reportCode = repRes.rows[0]?.report_code;

    await client.query('COMMIT');

    await notifyAllAdmins(
      wo.report_id,
      `Repair Awaiting Admin Review (${wo.work_order_code})`,
      `${tech.full_name} submitted completion evidence for #${reportCode}. Administrator approval required.`,
      'REPAIR_SUBMITTED'
    );

    await logAuditEvent(user.id, 'TECHNICIAN_SUBMIT_COMPLETION', 'WORK_ORDER', workOrderId, {
      workOrderCode: wo.work_order_code,
      afterEvidenceId: input.afterEvidenceId,
    });

    return await getWorkOrderById(workOrderId, user);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function reviewWorkOrderRepair(
  workOrderId: string,
  adminUser: User,
  input: AdminReviewWorkOrderInput
): Promise<WorkOrder> {
  if (adminUser.role !== UserRole.ADMIN) {
    throw new MaintenanceError(403, 'FORBIDDEN', 'Only an Administrator can approve or return a repair completion.');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const woRes = await client.query('SELECT * FROM work_orders WHERE id = $1 FOR UPDATE', [workOrderId]);
    if (woRes.rowCount === 0) {
      throw new MaintenanceError(404, 'WORK_ORDER_NOT_FOUND', 'Work order not found.');
    }
    const wo = woRes.rows[0];

    if (wo.status !== WorkOrderStatus.AWAITING_VERIFICATION) {
      throw new MaintenanceError(
        400,
        'NOT_AWAITING_VERIFICATION',
        `Work order must be in AWAITING_VERIFICATION status to review (currently ${wo.status}).`
      );
    }

    const repRes = await client.query('SELECT * FROM reports WHERE id = $1 FOR UPDATE', [wo.report_id]);
    const report = repRes.rows[0];

    if (input.decision === 'APPROVE') {
      await client.query(
        `UPDATE work_orders
         SET status = 'COMPLETED',
             completed_at = NOW(),
             admin_review_notes = $1,
             reviewed_by = $2,
             reviewed_at = NOW(),
             updated_at = NOW()
         WHERE id = $3`,
        [input.remarks.trim(), adminUser.id, workOrderId]
      );

      await client.query(
        `INSERT INTO work_order_updates (work_order_id, actor_id, action_type, previous_status, new_status, notes)
         VALUES ($1, $2, 'APPROVED', 'AWAITING_VERIFICATION', 'COMPLETED', $3)`,
        [workOrderId, adminUser.id, input.remarks.trim()]
      );

      // Attach repair evidence to images ledger if not already added
      if (wo.repair_evidence_id) {
        const evRes = await client.query('SELECT * FROM evidence_uploads WHERE id = $1', [wo.repair_evidence_id]);
        if ((evRes.rowCount ?? 0) > 0) {
          const ev = evRes.rows[0];
          const existingImg = await client.query(
            `SELECT 1 FROM images WHERE report_id = $1 AND image_type = 'REPAIR_EVIDENCE' AND sha256_hash = $2`,
            [report.id, ev.sha256_hash]
          );
          if ((existingImg.rowCount ?? 0) === 0) {
            await client.query(
              `INSERT INTO images (report_id, image_type, storage_path, file_size_bytes, mime_type, sha256_hash, metadata)
               VALUES ($1, 'REPAIR_EVIDENCE', $2, $3, $4, $5, $6)`,
              [
                report.id,
                ev.storage_path,
                ev.file_size_bytes,
                ev.mime_type,
                ev.sha256_hash,
                JSON.stringify({ workOrderId, reviewedBy: adminUser.id }),
              ]
            );
          }
        }
      }

      // Resolve linked report
      await client.query(
        `UPDATE reports
         SET status = 'RESOLVED',
             resolved_at = NOW(),
             resolved_by = $1,
             resolution_notes = $2,
             repair_evidence_id = COALESCE($3, repair_evidence_id),
             updated_at = NOW()
         WHERE id = $4`,
        [adminUser.id, input.remarks.trim(), wo.repair_evidence_id || null, report.id]
      );

      await client.query(
        `INSERT INTO status_history (report_id, old_status, new_status, changed_by, remarks)
         VALUES ($1, $2, 'RESOLVED', $3, $4)`,
        [report.id, report.status, adminUser.id, `Work Order ${wo.work_order_code} approved: ${input.remarks.trim()}`]
      );

      // Safety invariant: Resolving a complaint does NOT automatically assume operational working state
      // unless the administrator explicitly confirms physical operation AND no other active fault remains.
      if (report.streetlight_id) {
        const otherActiveRes = await client.query(
          `SELECT COUNT(*)::int AS cnt FROM reports WHERE streetlight_id = $1 AND id <> $2 AND status NOT IN ('RESOLVED', 'REJECTED', 'DUPLICATE')`,
          [report.streetlight_id, report.id]
        );
        const otherActive = otherActiveRes.rows[0]?.cnt || 0;
        const nextAssetStatus =
          otherActive > 0 ? 'DEFECTIVE' : input.confirmStreetlightWorking ? 'WORKING' : 'UNKNOWN';

        await client.query(
          `UPDATE streetlights SET verified_operational_status = $1, last_inspected_at = NOW(), updated_at = NOW() WHERE id = $2`,
          [nextAssetStatus, report.streetlight_id]
        );
      }

      await client.query('COMMIT');

      // Notify resident & technician
      try {
        await createNotification(
          report.user_id,
          report.id,
          'Streetlight Repaired & Resolved',
          `Complaint #${report.report_code} has been verified and resolved (${wo.work_order_code}).`,
          'RESOLVED'
        );
      } catch (_e) {}

      await notifyTechnicianByTechId(
        wo.technician_id,
        report.id,
        `Repair Approved (${wo.work_order_code})`,
        `Administrator approved your repair on #${report.report_code}: ${input.remarks.trim()}`,
        'REPAIR_APPROVED'
      );

      await logAuditEvent(adminUser.id, 'APPROVE_WORK_ORDER_REPAIR', 'WORK_ORDER', workOrderId, {
        workOrderCode: wo.work_order_code,
        reportId: report.id,
        confirmStreetlightWorking: input.confirmStreetlightWorking,
      });
    } else {
      // RETURN for rework
      await client.query(
        `UPDATE work_orders
         SET status = 'RETURNED',
             admin_review_notes = $1,
             reviewed_by = $2,
             reviewed_at = NOW(),
             updated_at = NOW()
         WHERE id = $3`,
        [input.remarks.trim(), adminUser.id, workOrderId]
      );

      await client.query(
        `INSERT INTO work_order_updates (work_order_id, actor_id, action_type, previous_status, new_status, notes)
         VALUES ($1, $2, 'RETURNED', 'AWAITING_VERIFICATION', 'RETURNED', $3)`,
        [workOrderId, adminUser.id, input.remarks.trim()]
      );

      await client.query(
        `INSERT INTO status_history (report_id, old_status, new_status, changed_by, remarks)
         VALUES ($1, $2, $2, $3, $4)`,
        [report.id, report.status, adminUser.id, `Work Order ${wo.work_order_code} returned for rework: ${input.remarks.trim()}`]
      );

      await client.query('COMMIT');

      await notifyTechnicianByTechId(
        wo.technician_id,
        report.id,
        `Repair Returned for Rework (${wo.work_order_code})`,
        `Administrator returned ${wo.work_order_code}: ${input.remarks.trim()}`,
        'REPAIR_RETURNED'
      );

      await logAuditEvent(adminUser.id, 'RETURN_WORK_ORDER_REPAIR', 'WORK_ORDER', workOrderId, {
        workOrderCode: wo.work_order_code,
        reason: input.remarks.trim(),
      });
    }

    return await getWorkOrderById(workOrderId, adminUser);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function reassignWorkOrder(
  workOrderId: string,
  input: ReassignWorkOrderInput,
  adminUserId: string
): Promise<WorkOrder> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const woRes = await client.query('SELECT * FROM work_orders WHERE id = $1 FOR UPDATE', [workOrderId]);
    if (woRes.rowCount === 0) {
      throw new MaintenanceError(404, 'WORK_ORDER_NOT_FOUND', 'Work order not found.');
    }
    const wo = woRes.rows[0];

    if (['COMPLETED', 'CANCELLED'].includes(wo.status)) {
      throw new MaintenanceError(400, 'CANNOT_REASSIGN_CLOSED', `Cannot reassign a work order in ${wo.status} status.`);
    }

    const techRes = await client.query('SELECT * FROM technicians WHERE id = $1', [input.technicianId]);
    if (techRes.rowCount === 0) {
      throw new MaintenanceError(404, 'TECHNICIAN_NOT_FOUND', 'Target technician not found.');
    }
    const newTech = techRes.rows[0];
    if (newTech.safety_certified === false) {
      throw new MaintenanceError(400, 'UNQUALIFIED_PERSONNEL', 'Target technician is not safety-certified.');
    }

    const oldTechnicianId = wo.technician_id;

    await client.query(
      `UPDATE work_orders
       SET technician_id = $1,
           status = 'ASSIGNED',
           accepted_at = NULL,
           delay_reason = NULL,
           updated_at = NOW()
       WHERE id = $2`,
      [input.technicianId, workOrderId]
    );

    await client.query(
      `INSERT INTO work_order_updates (work_order_id, actor_id, action_type, previous_status, new_status, notes)
       VALUES ($1, $2, 'REASSIGNED', $3, 'ASSIGNED', $4)`,
      [workOrderId, adminUserId, wo.status, `Reassigned to ${newTech.full_name}: ${input.reason.trim()}`]
    );

    await client.query(
      `INSERT INTO status_history (report_id, old_status, new_status, changed_by, remarks)
       VALUES ($1, 'IN_PROGRESS', 'IN_PROGRESS', $2, $3)`,
      [wo.report_id, adminUserId, `Work Order ${wo.work_order_code} reassigned to ${newTech.full_name}: ${input.reason.trim()}`]
    );

    await client.query('COMMIT');

    await notifyTechnicianByTechId(
      input.technicianId,
      wo.report_id,
      `Work Order Reassigned to You (${wo.work_order_code})`,
      `You have been assigned ${wo.work_order_code}. Reason: ${input.reason.trim()}`,
      'WORK_ORDER_ASSIGNED'
    );

    if (oldTechnicianId !== input.technicianId) {
      await notifyTechnicianByTechId(
        oldTechnicianId,
        wo.report_id,
        `Work Order Reassigned (${wo.work_order_code})`,
        `${wo.work_order_code} has been reassigned to another technician.`,
        'SYSTEM'
      );
    }

    await logAuditEvent(adminUserId, 'REASSIGN_WORK_ORDER', 'WORK_ORDER', workOrderId, {
      workOrderCode: wo.work_order_code,
      previousTechnicianId: oldTechnicianId,
      newTechnicianId: input.technicianId,
      reason: input.reason.trim(),
    });

    const list = await listWorkOrders();
    return list.find((o) => o.id === workOrderId)!;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
