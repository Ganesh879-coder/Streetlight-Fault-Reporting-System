import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { createApp } from '../src/app.js';
import { pool } from '../src/database/pool.js';
import {
  UserRole,
  FaultCategory,
  ReportStatus,
  WorkOrderStatus,
} from '@streetlight-care/shared';

describe('Phase 5 Technician Portal, Review Gate & Inventory Tests', () => {
  let server: http.Server;
  let baseUrl: string;

  const VALID_PNG_BUFFER = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64'
  );

  before(async () => {
    const app = createApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  function getAuthCookie(res: Response): string | null {
    const cookieHeader = res.headers.get('set-cookie');
    if (!cookieHeader) return null;
    const match = cookieHeader.match(/authToken=([^;]+)/);
    return match ? match[1] : null;
  }

  function buildMultipartPayload(
    fields: Record<string, string>,
    file: { fieldName: string; filename: string; buffer: Buffer; contentType: string }
  ): { body: Buffer; contentType: string } {
    const boundary = `----WebKitFormBoundary${crypto.randomBytes(12).toString('hex')}`;
    const chunks: Buffer[] = [];
    for (const [key, val] of Object.entries(fields)) {
      chunks.push(
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${val}\r\n`
        )
      );
    }
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${file.fieldName}"; filename="${file.filename}"\r\nContent-Type: ${file.contentType}\r\n\r\n`
      )
    );
    chunks.push(file.buffer);
    chunks.push(Buffer.from('\r\n'));
    chunks.push(Buffer.from(`--${boundary}--\r\n`));
    return {
      body: Buffer.concat(chunks),
      contentType: `multipart/form-data; boundary=${boundary}`,
    };
  }

  async function registerUser(prefix: string, role: 'RESIDENT' | 'ADMIN' = 'RESIDENT') {
    const email = `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@demo.belagavi.local`;
    const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: `${prefix} User`,
        email,
        password: 'Password123!',
      }),
    });
    assert.strictEqual(res.status, 201);
    const cookie = getAuthCookie(res);
    assert.ok(cookie);
    const json = (await res.json()) as any;
    const userId = json.data.user.id;
    if (role === 'ADMIN') {
      await pool.query('UPDATE users SET role = $1 WHERE id = $2', [UserRole.ADMIN, userId]);
    }
    return { userId, email, cookie };
  }

  async function loginAs(email: string, password: string) {
    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    return {
      status: res.status,
      cookie: getAuthCookie(res),
      json: (await res.json()) as any,
    };
  }

  async function stageEvidence(cookie: string, capturePurpose = 'FAULT_REPORT'): Promise<string> {
    const { body, contentType } = buildMultipartPayload(
      {
        captureSource: 'WEB_UPLOAD',
        capturePurpose,
        latitude: '15.8050',
        longitude: '74.4770',
        gpsAccuracyMeters: '6.0',
      },
      {
        fieldName: 'image',
        filename: `${capturePurpose.toLowerCase()}.png`,
        buffer: VALID_PNG_BUFFER,
        contentType: 'image/png',
      }
    );
    const res = await fetch(`${baseUrl}/api/v1/evidence`, {
      method: 'POST',
      headers: {
        Cookie: `authToken=${cookie}`,
        'Content-Type': contentType,
      },
      body,
    });
    assert.strictEqual(res.status, 201, `Evidence upload failed (${res.status})`);
    const json = (await res.json()) as any;
    return json.data.evidence.id;
  }

  async function provisionTechnician(
    adminCookie: string,
    name: string,
    emailPrefix: string
  ): Promise<{ technicianId: string; userId: string; email: string; cookie: string }> {
    const createRes = await fetch(`${baseUrl}/api/v1/admin/technicians`, {
      method: 'POST',
      headers: {
        Cookie: `authToken=${adminCookie}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fullName: name,
        phone: `+91 94481 ${Math.floor(10000 + Math.random() * 89999)}`,
        assignedZone: 'Macche Ward 52',
        specialization: 'ELECTRICAL_LINE',
        qualification: 'ITI Electrical Wireman',
        safetyCertified: true,
      }),
    });
    assert.strictEqual(createRes.status, 201);
    const techId = ((await createRes.json()) as any).data.technician.id;

    const email = `${emailPrefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@demo.belagavi.local`;
    const provRes = await fetch(`${baseUrl}/api/v1/admin/technicians/${techId}/account`, {
      method: 'POST',
      headers: {
        Cookie: `authToken=${adminCookie}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        password: 'TechPass123!',
        isActive: true,
      }),
    });
    assert.strictEqual(provRes.status, 200);
    const provJson = (await provRes.json()) as any;
    assert.strictEqual(provJson.data.technician.hasPortalAccount, true);
    assert.strictEqual(provJson.data.technician.accountActive, true);

    const loginRes = await loginAs(email, 'TechPass123!');
    assert.strictEqual(loginRes.status, 200);
    assert.strictEqual(loginRes.json.data.user.role, UserRole.TECHNICIAN);
    assert.strictEqual(loginRes.json.data.user.technicianId, techId);
    assert.ok(loginRes.cookie);

    return {
      technicianId: techId,
      userId: loginRes.json.data.user.id,
      email,
      cookie: loginRes.cookie!,
    };
  }

  it('1. Admin-only technician provisioning, suspension lockout, and role isolation', async () => {
    const resident = await registerUser('res_p5_sec');
    const admin = await registerUser('admin_p5_sec', 'ADMIN');

    // Resident cannot escalate role at registration or provision technicians
    const selfEscRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Hacker',
        email: `escalate_${Date.now()}@demo.belagavi.local`,
        password: 'Password123!',
        role: 'TECHNICIAN',
      }),
    });
    assert.strictEqual(selfEscRes.status, 201);
    const escData = (await selfEscRes.json()) as any;
    assert.strictEqual(escData.data.user.role, UserRole.RESIDENT);

    const resProvisionAttempt = await fetch(`${baseUrl}/api/v1/admin/technicians`, {
      method: 'POST',
      headers: { Cookie: `authToken=${resident.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: 'Unauthorized', phone: '9999999999' }),
    });
    assert.strictEqual(resProvisionAttempt.status, 403);

    // Resident blocked from all technician routes
    const resTechStats = await fetch(`${baseUrl}/api/v1/technician/stats`, {
      headers: { Cookie: `authToken=${resident.cookie}` },
    });
    assert.strictEqual(resTechStats.status, 403);

    const tech = await provisionTechnician(admin.cookie, 'Lineman Kiran (Demo)', 'tech_lockout');

    // Admin suspends technician account
    const suspRes = await fetch(`${baseUrl}/api/v1/admin/technicians/${tech.technicianId}`, {
      method: 'PATCH',
      headers: { Cookie: `authToken=${admin.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: false }),
    });
    assert.strictEqual(suspRes.status, 200);

    const blockedLogin = await loginAs(tech.email, 'TechPass123!');
    assert.strictEqual(blockedLogin.status, 403);

    // Existing JWT cookie is also blocked once account is deactivated
    const blockedSession = await fetch(`${baseUrl}/api/v1/technician/stats`, {
      headers: { Cookie: `authToken=${tech.cookie}` },
    });
    assert.strictEqual(blockedSession.status, 401);

    // Re-activating restores login cleanly
    const reactivateRes = await fetch(`${baseUrl}/api/v1/admin/technicians/${tech.technicianId}`, {
      method: 'PATCH',
      headers: { Cookie: `authToken=${admin.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: true }),
    });
    assert.strictEqual(reactivateRes.status, 200);
    const restoredLogin = await loginAs(tech.email, 'TechPass123!');
    assert.strictEqual(restoredLogin.status, 200);
  });

  it('2. Full 3-role workflow, assignment-scoped security, delay & rework loop, and streetlight safety check', async () => {
    const resident = await registerUser('res_p5_flow');
    const admin = await registerUser('admin_p5_flow', 'ADMIN');
    const techA = await provisionTechnician(admin.cookie, 'Lineman Ajay (Demo)', 'tech_a');
    const techB = await provisionTechnician(admin.cookie, 'Lineman Vijay (Demo)', 'tech_b');

    // Create a fresh pole so operational safety tests are completely deterministic
    const poleCode = `SL-BGV-T${Math.floor(1000 + Math.random() * 8999)}`;
    const poleRes = await fetch(`${baseUrl}/api/v1/streetlights`, {
      method: 'POST',
      headers: { Cookie: `authToken=${admin.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        poleNumber: poleCode,
        locality: 'Macche',
        wardNumber: 52,
        latitude: 15.8051,
        longitude: 74.4771,
        coordinateSource: 'SYNTHETIC_PILOT_SURVEY',
        isVerifiedAsset: true,
      }),
    });
    assert.strictEqual(poleRes.status, 201);
    const streetlightId = ((await poleRes.json()) as any).data.streetlight.id;

    // Resident stages evidence & submits two complaints on the same pole
    const ev1 = await stageEvidence(resident.cookie, 'FAULT_REPORT');
    const rep1Res = await fetch(`${baseUrl}/api/v1/reports`, {
      method: 'POST',
      headers: { Cookie: `authToken=${resident.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        evidenceId: ev1,
        streetlightId,
        category: FaultCategory.OUTAGE,
        description: 'Primary pole luminaire completely dark near Macche cross',
        addressText: 'Macche Cross Road, Belagavi',
      }),
    });
    assert.strictEqual(rep1Res.status, 201);
    const report1Id = ((await rep1Res.json()) as any).data.report.id;

    const ev2 = await stageEvidence(resident.cookie, 'FAULT_REPORT');
    const rep2Res = await fetch(`${baseUrl}/api/v1/reports`, {
      method: 'POST',
      headers: { Cookie: `authToken=${resident.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        evidenceId: ev2,
        streetlightId,
        category: FaultCategory.EXPOSED_WIRING,
        description: 'Secondary loose feeder cable on same pole',
        addressText: 'Macche Cross Road, Belagavi',
      }),
    });
    assert.strictEqual(rep2Res.status, 201);
    const report2Id = ((await rep2Res.json()) as any).data.report.id;

    // Verify both reports to PENDING_VERIFICATION
    for (const rid of [report1Id, report2Id]) {
      const vRes = await fetch(`${baseUrl}/api/v1/admin/reports/${rid}/status`, {
        method: 'PATCH',
        headers: { Cookie: `authToken=${admin.cookie}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          newStatus: ReportStatus.PENDING_VERIFICATION,
          remarks: 'Verified fault location',
        }),
      });
      assert.strictEqual(vRes.status, 200);
    }

    // Concurrent assignment race test on report1Id
    const [race1, race2] = await Promise.all([
      fetch(`${baseUrl}/api/v1/admin/work-orders/assign`, {
        method: 'POST',
        headers: { Cookie: `authToken=${admin.cookie}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportId: report1Id,
          technicianId: techA.technicianId,
          priority: 'HIGH',
          instructions: 'Inspect LED driver and cable lug',
        }),
      }),
      fetch(`${baseUrl}/api/v1/admin/work-orders/assign`, {
        method: 'POST',
        headers: { Cookie: `authToken=${admin.cookie}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportId: report1Id,
          technicianId: techB.technicianId,
          priority: 'HIGH',
          instructions: 'Duplicate concurrent dispatch test',
        }),
      }),
    ]);

    const raceStatuses = [race1.status, race2.status].sort();
    assert.deepStrictEqual(raceStatuses, [201, 400]);
    const winnerRes = race1.status === 201 ? race1 : race2;
    const wo1 = ((await winnerRes.json()) as any).data.workOrder;
    const assignedTech = wo1.technicianId === techA.technicianId ? techA : techB;
    const otherTech = wo1.technicianId === techA.technicianId ? techB : techA;

    // Assignment-scoped permission checks: otherTech gets 403 on WO detail & evidence
    const unauthorizedWoGet = await fetch(`${baseUrl}/api/v1/technician/work-orders/${wo1.id}`, {
      headers: { Cookie: `authToken=${otherTech.cookie}` },
    });
    assert.strictEqual(unauthorizedWoGet.status, 403);

    const unauthorizedEvGet = await fetch(`${baseUrl}/api/v1/evidence/${ev1}/image`, {
      headers: { Cookie: `authToken=${otherTech.cookie}` },
    });
    assert.strictEqual(unauthorizedEvGet.status, 403);

    const authorizedEvGet = await fetch(`${baseUrl}/api/v1/evidence/${ev1}/image`, {
      headers: { Cookie: `authToken=${assignedTech.cookie}` },
    });
    assert.strictEqual(authorizedEvGet.status, 200);

    // Reassign work order to otherTech and verify permissions swap cleanly
    const reassignRes = await fetch(`${baseUrl}/api/v1/admin/work-orders/${wo1.id}/reassign`, {
      method: 'POST',
      headers: { Cookie: `authToken=${admin.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        technicianId: otherTech.technicianId,
        reason: 'Route reallocation to nearest lineman',
      }),
    });
    assert.strictEqual(reassignRes.status, 200);

    const oldTechEv = await fetch(`${baseUrl}/api/v1/evidence/${ev1}/image`, {
      headers: { Cookie: `authToken=${assignedTech.cookie}` },
    });
    assert.strictEqual(oldTechEv.status, 403);

    // Continue lifecycle as current owner (otherTech)
    const activeTech = otherTech;

    // Accept
    const acceptRes = await fetch(`${baseUrl}/api/v1/technician/work-orders/${wo1.id}/accept`, {
      method: 'POST',
      headers: { Cookie: `authToken=${activeTech.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes: 'En route to Macche Cross' }),
    });
    assert.strictEqual(acceptRes.status, 200);
    assert.strictEqual(((await acceptRes.json()) as any).data.workOrder.status, WorkOrderStatus.ACCEPTED);

    // Upload before evidence & start repair
    const beforeEv = await stageEvidence(activeTech.cookie, 'BEFORE_REPAIR');
    const startRes = await fetch(`${baseUrl}/api/v1/technician/work-orders/${wo1.id}/start`, {
      method: 'POST',
      headers: { Cookie: `authToken=${activeTech.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ beforeEvidenceId: beforeEv, notes: 'Ladder set up, power isolated' }),
    });
    assert.strictEqual(startRes.status, 200);
    assert.strictEqual(((await startRes.json()) as any).data.workOrder.status, WorkOrderStatus.IN_PROGRESS);

    // Report delay
    const delayRes = await fetch(`${baseUrl}/api/v1/technician/work-orders/${wo1.id}/progress`, {
      method: 'POST',
      headers: { Cookie: `authToken=${activeTech.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        notes: 'Awaiting 60W LED driver module from sub-station store',
        isDelayed: true,
        delayReason: 'Spare driver requisition delay',
        estimatedCompletionAt: new Date(Date.now() + 86400000).toISOString(),
        checklist: { safetyIsolationChecked: true, fixtureInspected: true },
      }),
    });
    assert.strictEqual(delayRes.status, 200);
    assert.strictEqual(((await delayRes.json()) as any).data.workOrder.status, WorkOrderStatus.DELAYED);

    // Verify comprehensive analytics shows delayedOrders >= 1
    const statsMid = await fetch(`${baseUrl}/api/v1/admin/analytics/comprehensive`, {
      headers: { Cookie: `authToken=${admin.cookie}` },
    });
    assert.strictEqual(statsMid.status, 200);
    const statsMidJson = (await statsMid.json()) as any;
    assert.ok(statsMidJson.data.stats.maintenancePerformance.delayedOrders >= 1);

    // Technician cannot self-approve completion via admin review route
    const selfReviewRes = await fetch(`${baseUrl}/api/v1/admin/work-orders/${wo1.id}/review`, {
      method: 'POST',
      headers: { Cookie: `authToken=${activeTech.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        decision: 'APPROVE',
        remarks: 'Self approval attempt',
        confirmStreetlightWorking: true,
      }),
    });
    assert.strictEqual(selfReviewRes.status, 403);

    // Upload after evidence & submit completion -> AWAITING_VERIFICATION (complaint stays IN_PROGRESS!)
    const afterEv = await stageEvidence(activeTech.cookie, 'AFTER_REPAIR');
    const completeRes = await fetch(`${baseUrl}/api/v1/technician/work-orders/${wo1.id}/complete`, {
      method: 'POST',
      headers: { Cookie: `authToken=${activeTech.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        completionNotes: 'Replaced 60W driver & secured MCB box cleanly.',
        afterEvidenceId: afterEv,
        beforeEvidenceId: beforeEv,
        checklist: {
          safetyIsolationChecked: true,
          fixtureInspected: true,
          wiringChecked: true,
          powerSupplyTested: true,
          lampReplacedOrRepaired: true,
          postRepairTestPassed: true,
        },
      }),
    });
    assert.strictEqual(completeRes.status, 200);
    assert.strictEqual(
      ((await completeRes.json()) as any).data.workOrder.status,
      WorkOrderStatus.AWAITING_VERIFICATION
    );

    // Confirm complaint 1 is NOT auto-resolved before admin verification
    const rep1Mid = await fetch(`${baseUrl}/api/v1/reports/${report1Id}`, {
      headers: { Cookie: `authToken=${resident.cookie}` },
    });
    assert.strictEqual(((await rep1Mid.json()) as any).data.report.status, ReportStatus.IN_PROGRESS);

    // Duplicate completion while AWAITING_VERIFICATION must be rejected
    const dupComplete = await fetch(`${baseUrl}/api/v1/technician/work-orders/${wo1.id}/complete`, {
      method: 'POST',
      headers: { Cookie: `authToken=${activeTech.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        completionNotes: 'Duplicate submission attempt',
        afterEvidenceId: afterEv,
        checklist: {
          safetyIsolationChecked: true,
          fixtureInspected: true,
          wiringChecked: true,
          powerSupplyTested: true,
          lampReplacedOrRepaired: true,
          postRepairTestPassed: true,
        },
      }),
    });
    assert.strictEqual(dupComplete.status, 400);

    // Legacy resolution endpoints CANNOT bypass Phase 5 repair verification gate
    const legacyPatchBypass = await fetch(`${baseUrl}/api/v1/admin/reports/${report1Id}/status`, {
      method: 'PATCH',
      headers: { Cookie: `authToken=${admin.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ newStatus: ReportStatus.RESOLVED, remarks: 'Attempt bypass status patch' }),
    });
    assert.strictEqual(legacyPatchBypass.status, 409);

    const legacyPostBypass = await fetch(`${baseUrl}/api/v1/admin/reports/${report1Id}/resolution`, {
      method: 'POST',
      headers: { Cookie: `authToken=${admin.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ remarks: 'Attempt bypass direct resolution' }),
    });
    assert.strictEqual(legacyPostBypass.status, 409);

    const legacyPoleSolveBypass = await fetch(`${baseUrl}/api/v1/streetlights/${streetlightId}/status`, {
      method: 'PATCH',
      headers: { Cookie: `authToken=${admin.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'SOLVED', remarks: 'Attempt bypass via pole SOLVED' }),
    });
    assert.strictEqual(legacyPoleSolveBypass.status, 409);

    // Admin returns work order for rework -> RETURNED
    const returnRes = await fetch(`${baseUrl}/api/v1/admin/work-orders/${wo1.id}/review`, {
      method: 'POST',
      headers: { Cookie: `authToken=${admin.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        decision: 'RETURN',
        remarks: 'Please tighten weatherproof gland on bottom junction box',
        confirmStreetlightWorking: false,
      }),
    });
    assert.strictEqual(returnRes.status, 200);
    assert.strictEqual(((await returnRes.json()) as any).data.workOrder.status, WorkOrderStatus.RETURNED);

    // Technician resubmits completion
    const resubmitRes = await fetch(`${baseUrl}/api/v1/technician/work-orders/${wo1.id}/complete`, {
      method: 'POST',
      headers: { Cookie: `authToken=${activeTech.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        completionNotes: 'Weatherproof gland tightened and retested at load.',
        afterEvidenceId: afterEv,
        checklist: {
          safetyIsolationChecked: true,
          fixtureInspected: true,
          wiringChecked: true,
          powerSupplyTested: true,
          lampReplacedOrRepaired: true,
          postRepairTestPassed: true,
        },
      }),
    });
    assert.strictEqual(resubmitRes.status, 200);

    // Admin approves wo1 with confirmStreetlightWorking: true, BUT report2Id is still active on same pole -> pole must NOT mark WORKING
    const approve1Res = await fetch(`${baseUrl}/api/v1/admin/work-orders/${wo1.id}/review`, {
      method: 'POST',
      headers: { Cookie: `authToken=${admin.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        decision: 'APPROVE',
        remarks: 'Repair approved; waiting on secondary fault closure on pole',
        confirmStreetlightWorking: true,
      }),
    });
    assert.strictEqual(approve1Res.status, 200);
    assert.strictEqual(((await approve1Res.json()) as any).data.workOrder.status, WorkOrderStatus.COMPLETED);

    const poleCheckMid = await pool.query(
      'SELECT verified_operational_status FROM streetlights WHERE id = $1',
      [streetlightId]
    );
    assert.notStrictEqual(poleCheckMid.rows[0].verified_operational_status, 'WORKING');

    // Now assign, complete, and approve report2Id (the last active fault on the pole) -> pole safely marks WORKING
    const wo2Res = await fetch(`${baseUrl}/api/v1/admin/work-orders/assign`, {
      method: 'POST',
      headers: { Cookie: `authToken=${admin.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reportId: report2Id,
        technicianId: activeTech.technicianId,
        priority: 'MEDIUM',
        instructions: 'Secure feeder lug',
      }),
    });
    assert.strictEqual(wo2Res.status, 201);
    const wo2Id = ((await wo2Res.json()) as any).data.workOrder.id;

    const wo2Accept = await fetch(`${baseUrl}/api/v1/technician/work-orders/${wo2Id}/accept`, {
      method: 'POST',
      headers: { Cookie: `authToken=${activeTech.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes: 'Accepting feeder lug work order' }),
    });
    assert.strictEqual(wo2Accept.status, 200);

    const afterEv2 = await stageEvidence(activeTech.cookie, 'AFTER_REPAIR');
    const wo2Complete = await fetch(`${baseUrl}/api/v1/technician/work-orders/${wo2Id}/complete`, {
      method: 'POST',
      headers: { Cookie: `authToken=${activeTech.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        completionNotes: 'Feeder lug secured & tested cleanly.',
        afterEvidenceId: afterEv2,
        checklist: {
          safetyIsolationChecked: true,
          fixtureInspected: true,
          wiringChecked: true,
          powerSupplyTested: true,
          lampReplacedOrRepaired: true,
          postRepairTestPassed: true,
        },
      }),
    });
    assert.strictEqual(wo2Complete.status, 200);

    const approve2Res = await fetch(`${baseUrl}/api/v1/admin/work-orders/${wo2Id}/review`, {
      method: 'POST',
      headers: { Cookie: `authToken=${admin.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        decision: 'APPROVE',
        remarks: 'All faults cleared and pole verified lit.',
        confirmStreetlightWorking: true,
      }),
    });
    assert.strictEqual(approve2Res.status, 200);

    const poleCheckFinal = await pool.query(
      'SELECT verified_operational_status FROM streetlights WHERE id = $1',
      [streetlightId]
    );
    assert.strictEqual(poleCheckFinal.rows[0].verified_operational_status, 'WORKING');

    // Verify notifications arrived across ALL 3 roles & milestones
    const resNotifs = await fetch(`${baseUrl}/api/v1/notifications`, {
      headers: { Cookie: `authToken=${resident.cookie}` },
    });
    const resNotifRows = ((await resNotifs.json()) as any).data.notifications;
    const resNotifTypes = resNotifRows.map((n: any) => n.type);
    const resNotifTitles = resNotifRows.map((n: any) => n.title);
    assert.ok(resNotifTypes.includes('IN_PROGRESS'));
    assert.ok(resNotifTitles.some((t: string) => t.includes('On-Site Repair Started')));
    assert.ok(resNotifTypes.includes('WORK_ORDER_DELAYED'));
    assert.ok(resNotifTypes.includes('RESOLVED'));

    const techNotifs = await fetch(`${baseUrl}/api/v1/notifications`, {
      headers: { Cookie: `authToken=${activeTech.cookie}` },
    });
    const techNotifTypes = ((await techNotifs.json()) as any).data.notifications.map((n: any) => n.type);
    assert.ok(techNotifTypes.includes('WORK_ORDER_ASSIGNED'));
    assert.ok(techNotifTypes.includes('REPAIR_RETURNED'));
    assert.ok(techNotifTypes.includes('REPAIR_APPROVED'));

    const oldTechNotifs = await fetch(`${baseUrl}/api/v1/notifications`, {
      headers: { Cookie: `authToken=${assignedTech.cookie}` },
    });
    const oldTechTitles = ((await oldTechNotifs.json()) as any).data.notifications.map((n: any) => n.title);
    assert.ok(oldTechTitles.some((t: string) => t.includes('Work Order Reassigned')));

    const adminNotifs = await fetch(`${baseUrl}/api/v1/notifications`, {
      headers: { Cookie: `authToken=${admin.cookie}` },
    });
    const adminNotifTypes = ((await adminNotifs.json()) as any).data.notifications.map((n: any) => n.type);
    assert.ok(adminNotifTypes.includes('WORK_ORDER_ACCEPTED'));
    assert.ok(adminNotifTypes.includes('IN_PROGRESS'));
    assert.ok(adminNotifTypes.includes('WORK_ORDER_DELAYED'));
    assert.ok(adminNotifTypes.includes('REPAIR_SUBMITTED'));
  });

  it('3. Stage F Admin Streetlight Inventory CRUD, Validation, Active-Complaint Archive Guard & Bulk CSV Import', async () => {
    const resident = await registerUser('res_p5_inv');
    const admin = await registerUser('admin_p5_inv', 'ADMIN');
    const tech = await provisionTechnician(admin.cookie, 'Lineman Suresh (Demo)', 'tech_inv');

    // Non-admins blocked from admin inventory endpoints
    for (const cookie of [resident.cookie, tech.cookie]) {
      const listRes = await fetch(`${baseUrl}/api/v1/streetlights/admin/all`, {
        headers: { Cookie: `authToken=${cookie}` },
      });
      assert.strictEqual(listRes.status, 403);

      const createRes = await fetch(`${baseUrl}/api/v1/streetlights`, {
        method: 'POST',
        headers: { Cookie: `authToken=${cookie}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          poleNumber: 'SL-UNAUTH-1',
          locality: 'Macche',
          latitude: 15.805,
          longitude: 74.477,
        }),
      });
      assert.strictEqual(createRes.status, 403);
    }

    // Invalid coordinates outside Belagavi bounding box must fail Zod validation
    const badCoordRes = await fetch(`${baseUrl}/api/v1/streetlights`, {
      method: 'POST',
      headers: { Cookie: `authToken=${admin.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        poleNumber: 'SL-BADCOORD-1',
        locality: 'OutOfBounds',
        latitude: 28.6139,
        longitude: 77.209,
      }),
    });
    assert.strictEqual(badCoordRes.status, 400);

    // Admin creates pole
    const uniquePole = `SL-BGV-INV-${Math.floor(1000 + Math.random() * 8999)}`;
    const createRes = await fetch(`${baseUrl}/api/v1/streetlights`, {
      method: 'POST',
      headers: { Cookie: `authToken=${admin.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        poleNumber: uniquePole,
        locality: 'Tilakwadi',
        wardNumber: 28,
        latitude: 15.839,
        longitude: 74.502,
        coordinateSource: 'FIELD_SURVEY',
        isVerifiedAsset: false,
      }),
    });
    assert.strictEqual(createRes.status, 201);
    const poleId = ((await createRes.json()) as any).data.streetlight.id;

    // Duplicate pole identifier must return 409
    const dupPoleRes = await fetch(`${baseUrl}/api/v1/streetlights`, {
      method: 'POST',
      headers: { Cookie: `authToken=${admin.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        poleNumber: uniquePole,
        locality: 'Tilakwadi',
        latitude: 15.839,
        longitude: 74.502,
      }),
    });
    assert.strictEqual(dupPoleRes.status, 409);

    // Link an active complaint to this pole and verify archiving is safely blocked (409)
    const activeEv = await stageEvidence(resident.cookie, 'FAULT_REPORT');
    const repActiveRes = await fetch(`${baseUrl}/api/v1/reports`, {
      method: 'POST',
      headers: { Cookie: `authToken=${resident.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        evidenceId: activeEv,
        streetlightId: poleId,
        category: FaultCategory.FLICKERING,
        description: 'Flickering lamp prevents safe archival while open',
      }),
    });
    assert.strictEqual(repActiveRes.status, 201);
    const openRepId = ((await repActiveRes.json()) as any).data.report.id;

    const blockedArchiveRes = await fetch(`${baseUrl}/api/v1/streetlights/${poleId}`, {
      method: 'PATCH',
      headers: { Cookie: `authToken=${admin.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ isArchived: true }),
    });
    assert.strictEqual(blockedArchiveRes.status, 409);

    // Close complaint (mark REJECTED / resolved with no work order) -> archival succeeds & preserves report history
    await fetch(`${baseUrl}/api/v1/admin/reports/${openRepId}/status`, {
      method: 'PATCH',
      headers: { Cookie: `authToken=${admin.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ newStatus: ReportStatus.REJECTED, remarks: 'Pole decommissioned and scheduled for archive' }),
    });

    const patchRes = await fetch(`${baseUrl}/api/v1/streetlights/${poleId}`, {
      method: 'PATCH',
      headers: { Cookie: `authToken=${admin.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        landmark: 'Near Tilakwadi 2nd Gate',
        isVerifiedAsset: true,
        isArchived: true,
      }),
    });
    assert.strictEqual(patchRes.status, 200);
    const patched = ((await patchRes.json()) as any).data.streetlight;
    assert.strictEqual(patched.isVerifiedAsset, true);
    assert.strictEqual(patched.isArchived, true);

    // Existing complaint history preserved on archived asset detail
    const detailAfterArchive = await fetch(`${baseUrl}/api/v1/streetlights/${poleId}`);
    assert.strictEqual(detailAfterArchive.status, 200);
    const archivedDetailJson = (await detailAfterArchive.json()) as any;
    assert.ok(archivedDetailJson.data.streetlight.reports.some((r: any) => r.id === openRepId));

    // Archived pole hidden from public map endpoint, visible when admin passes includeArchived=true
    const publicMap = await fetch(`${baseUrl}/api/v1/streetlights`);
    const publicPoles = ((await publicMap.json()) as any).data.streetlights;
    assert.ok(!publicPoles.some((p: any) => p.id === poleId));

    const adminMap = await fetch(`${baseUrl}/api/v1/streetlights/admin/all?includeArchived=true`, {
      headers: { Cookie: `authToken=${admin.cookie}` },
    });
    const adminPoles = ((await adminMap.json()) as any).data.streetlights;
    assert.ok(adminPoles.some((p: any) => p.id === poleId));

    // Bulk CSV import with valid rows + duplicate + invalid row
    const tag = Math.floor(1000 + Math.random() * 8999);
    const csvText = [
      'poleNumber,locality,wardNumber,latitude,longitude,poleType,lampType,addressText,landmark,coordinateSource,isVerifiedAsset',
      `SL-CSV-${tag}A,Camp,14,15.8612,74.5091,Steel Tubular,LED 90W,Camp Road,Near Church,MUNICIPAL_GIS,true`,
      `SL-CSV-${tag}B,Vadgaon,31,15.8291,74.5210,Concrete,LED 60W,Vadgaon Main,Opp School,FIELD_SURVEY,false`,
      `${uniquePole},Tilakwadi,28,15.839,74.502,Steel,LED,Dup,Dup,MUNICIPAL_GIS,false`,
      `SL-CSV-${tag}BAD,Camp,14,99.999,74.509,Steel,LED,BadCoord,BadCoord,MUNICIPAL_GIS,false`,
    ].join('\n');

    const bulkRes = await fetch(`${baseUrl}/api/v1/streetlights/bulk-import`, {
      method: 'POST',
      headers: { Cookie: `authToken=${admin.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ csvText, defaultCoordinateSource: 'MUNICIPAL_GIS' }),
    });
    assert.strictEqual(bulkRes.status, 201);
    const bulkJson = ((await bulkRes.json()) as any).data;
    assert.strictEqual(bulkJson.importedCount, 2);
    assert.strictEqual(bulkJson.skippedDuplicates, 1);
    assert.strictEqual(bulkJson.errors.length, 1);

    // Audit records recorded for inventory mutations
    const invAudit = await fetch(`${baseUrl}/api/v1/admin/audit-logs?action=BULK_IMPORT_STREETLIGHTS`, {
      headers: { Cookie: `authToken=${admin.cookie}` },
    });
    assert.strictEqual(invAudit.status, 200);
    assert.ok(((await invAudit.json()) as any).data.logs.length > 0);
  });

  it('4. Concurrent duplicate completion prevention & invalid state transition enforcement', async () => {
    const resident = await registerUser('res_p5_conc');
    const admin = await registerUser('admin_p5_conc', 'ADMIN');
    const tech = await provisionTechnician(admin.cookie, 'Lineman Prasad (Demo)', 'tech_conc');

    const ev = await stageEvidence(resident.cookie, 'FAULT_REPORT');
    const repRes = await fetch(`${baseUrl}/api/v1/reports`, {
      method: 'POST',
      headers: { Cookie: `authToken=${resident.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        evidenceId: ev,
        category: FaultCategory.BROKEN_FIXTURE,
        description: 'Broken polycarbonate luminaire cover',
      }),
    });
    const repId = ((await repRes.json()) as any).data.report.id;

    const woRes = await fetch(`${baseUrl}/api/v1/admin/work-orders/assign`, {
      method: 'POST',
      headers: { Cookie: `authToken=${admin.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ reportId: repId, technicianId: tech.technicianId, priority: 'HIGH' }),
    });
    const woId = ((await woRes.json()) as any).data.workOrder.id;

    const techAfter = await stageEvidence(tech.cookie, 'AFTER_REPAIR');
    const validChecklist = {
      safetyIsolationChecked: true,
      fixtureInspected: true,
      wiringChecked: true,
      powerSupplyTested: true,
      lampReplacedOrRepaired: true,
      postRepairTestPassed: true,
    };

    // Cannot submit completion directly from ASSIGNED
    const prematureComplete = await fetch(`${baseUrl}/api/v1/technician/work-orders/${woId}/complete`, {
      method: 'POST',
      headers: { Cookie: `authToken=${tech.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        completionNotes: 'Premature completion without accept',
        afterEvidenceId: techAfter,
        checklist: validChecklist,
      }),
    });
    assert.strictEqual(prematureComplete.status, 400);

    // Accept cleanly, then race two concurrent completions -> [200, 400]
    await fetch(`${baseUrl}/api/v1/technician/work-orders/${woId}/accept`, {
      method: 'POST',
      headers: { Cookie: `authToken=${tech.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes: 'Accepted' }),
    });

    const [c1, c2] = await Promise.all([
      fetch(`${baseUrl}/api/v1/technician/work-orders/${woId}/complete`, {
        method: 'POST',
        headers: { Cookie: `authToken=${tech.cookie}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          completionNotes: 'Race completion #1',
          afterEvidenceId: techAfter,
          checklist: validChecklist,
        }),
      }),
      fetch(`${baseUrl}/api/v1/technician/work-orders/${woId}/complete`, {
        method: 'POST',
        headers: { Cookie: `authToken=${tech.cookie}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          completionNotes: 'Race completion #2',
          afterEvidenceId: techAfter,
          checklist: validChecklist,
        }),
      }),
    ]);
    assert.deepStrictEqual([c1.status, c2.status].sort(), [200, 400]);
  });
});
