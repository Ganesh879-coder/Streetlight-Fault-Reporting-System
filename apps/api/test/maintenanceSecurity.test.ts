import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { createApp } from '../src/app.js';
import { pool } from '../src/database/pool.js';
import { UserRole, FaultCategory, ReportStatus } from '@streetlight-care/shared';

describe('Phase 4 Maintenance & Security Integration Tests', () => {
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
    file?: { fieldName: string; filename: string; buffer: Buffer; contentType: string }
  ): { body: Buffer; contentType: string } {
    const boundary = `----WebKitFormBoundary${crypto.randomBytes(16).toString('hex')}`;
    const chunks: Buffer[] = [];

    for (const [key, val] of Object.entries(fields)) {
      chunks.push(
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${val}\r\n`
        )
      );
    }

    if (file) {
      chunks.push(
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="${file.fieldName}"; filename="${file.filename}"\r\nContent-Type: ${file.contentType}\r\n\r\n`
        )
      );
      chunks.push(file.buffer);
      chunks.push(Buffer.from('\r\n'));
    }

    chunks.push(Buffer.from(`--${boundary}--\r\n`));

    return {
      body: Buffer.concat(chunks),
      contentType: `multipart/form-data; boundary=${boundary}`,
    };
  }

  async function registerTestUser(emailPrefix: string, role: 'RESIDENT' | 'ADMIN' = 'RESIDENT') {
    const email = `${emailPrefix}_${Date.now()}_${Math.random().toString(36).substring(7)}@test.local`;
    const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Test User',
        email,
        password: 'Password123!',
      }),
    });
    assert.strictEqual(res.status, 201);
    const cookie = getAuthCookie(res);
    assert.ok(cookie, 'Auth cookie must be present');
    const data = (await res.json()) as any;
    const userId = data.data.user.id;

    if (role === 'ADMIN') {
      await pool.query('UPDATE users SET role = $1 WHERE id = $2', [UserRole.ADMIN, userId]);
    }

    return { userId, email, cookie };
  }

  async function stageEvidence(cookie: string): Promise<string> {
    const { body, contentType } = buildMultipartPayload(
      {
        latitude: '15.8497',
        longitude: '74.4977',
        gpsAccuracyMeters: '5.0',
      },
      {
        fieldName: 'image',
        filename: 'fault_test.png',
        buffer: VALID_PNG_BUFFER,
        contentType: 'image/png',
      }
    );

    const res = await fetch(`${baseUrl}/api/v1/evidence`, {
      method: 'POST',
      headers: {
        'Cookie': `authToken=${cookie}`,
        'Content-Type': contentType,
      },
      body,
    });
    assert.strictEqual(res.status, 201);
    const data = (await res.json()) as any;
    return data.data.evidence.id;
  }

  it('1. Full Maintenance Workflow: report -> verify -> work order assignment -> technician linkage -> audit log', async () => {
    const resident = await registerTestUser('res_maint');
    const admin = await registerTestUser('admin_maint', 'ADMIN');

    // 1. Resident uploads evidence and submits complaint
    const evidenceId = await stageEvidence(resident.cookie);

    const repRes = await fetch(`${baseUrl}/api/v1/reports`, {
      method: 'POST',
      headers: {
        'Cookie': `authToken=${resident.cookie}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        evidenceId,
        category: FaultCategory.FLICKERING,
        description: 'Streetlight pole flickering intermittently on 5th cross',
        addressText: '5th Cross, Macche, Belagavi',
      }),
    });
    assert.strictEqual(repRes.status, 201);
    const repData = (await repRes.json()) as any;
    const reportId = repData.data.report.id;
    assert.ok(reportId);

    // 2. Admin advances report to PENDING_VERIFICATION
    const verifyRes = await fetch(`${baseUrl}/api/v1/admin/reports/${reportId}/status`, {
      method: 'PATCH',
      headers: {
        'Cookie': `authToken=${admin.cookie}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        newStatus: ReportStatus.PENDING_VERIFICATION,
        remarks: 'Verified photo evidence and pole location',
      }),
    });
    assert.strictEqual(verifyRes.status, 200);

    // 3. Admin gets available technicians list
    const techRes = await fetch(`${baseUrl}/api/v1/admin/technicians`, {
      method: 'GET',
      headers: {
        'Cookie': `authToken=${admin.cookie}`,
      },
    });
    assert.strictEqual(techRes.status, 200);
    const techData = (await techRes.json()) as any;
    assert.ok(Array.isArray(techData.data.technicians));
    assert.ok(techData.data.technicians.length > 0);
    const technician = techData.data.technicians[0];

    // 4. Admin creates maintenance work order assigning the complaint to technician
    const woRes = await fetch(`${baseUrl}/api/v1/admin/work-orders/assign`, {
      method: 'POST',
      headers: {
        'Cookie': `authToken=${admin.cookie}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        reportId,
        technicianId: technician.id,
        priority: 'HIGH',
        estimatedCost: 1500,
        instructions: 'Replace starter and test circuit',
      }),
    });
    assert.strictEqual(woRes.status, 201);
    const woData = (await woRes.json()) as any;
    assert.strictEqual(woData.success, true);
    assert.strictEqual(woData.data.workOrder.technicianId, technician.id);
    assert.strictEqual(woData.data.workOrder.reportId, reportId);
    assert.strictEqual(woData.data.workOrder.status, 'ASSIGNED');
    assert.ok(woData.data.workOrder.workOrderCode);

    // 5. Verify report status updated to IN_PROGRESS
    const repCheck = await fetch(`${baseUrl}/api/v1/reports/${reportId}`, {
      method: 'GET',
      headers: {
        'Cookie': `authToken=${resident.cookie}`,
      },
    });
    assert.strictEqual(repCheck.status, 200);
    const repCheckData = (await repCheck.json()) as any;
    assert.strictEqual(repCheckData.data.report.status, 'IN_PROGRESS');

    // 6. Verify audit log entry was created
    const auditRes = await fetch(`${baseUrl}/api/v1/admin/audit-logs?action=ASSIGN_WORK_ORDER`, {
      method: 'GET',
      headers: {
        'Cookie': `authToken=${admin.cookie}`,
      },
    });
    assert.strictEqual(auditRes.status, 200);
    const auditData = (await auditRes.json()) as any;
    assert.ok(auditData.data.logs.length > 0);
    const matchedLog = auditData.data.logs.find((l: any) => l.targetId === woData.data.workOrder.id);
    assert.ok(matchedLog, 'Audit log for work order assignment must exist');
    assert.strictEqual(matchedLog.action, 'ASSIGN_WORK_ORDER');
  });

  it('2. Security: Resident cannot assign work orders or access admin stats/audit logs (403 Forbidden)', async () => {
    const resident = await registerTestUser('res_sec');

    // Attempt to access admin stats
    const statsRes = await fetch(`${baseUrl}/api/v1/admin/stats`, {
      method: 'GET',
      headers: {
        'Cookie': `authToken=${resident.cookie}`,
      },
    });
    assert.strictEqual(statsRes.status, 403);

    // Attempt to access audit logs
    const auditRes = await fetch(`${baseUrl}/api/v1/admin/audit-logs`, {
      method: 'GET',
      headers: {
        'Cookie': `authToken=${resident.cookie}`,
      },
    });
    assert.strictEqual(auditRes.status, 403);

    // Attempt to list residents as resident
    const resList = await fetch(`${baseUrl}/api/v1/admin/residents`, {
      method: 'GET',
      headers: {
        'Cookie': `authToken=${resident.cookie}`,
      },
    });
    assert.strictEqual(resList.status, 403);

    // Attempt to assign work order as resident
    const fakeReportId = '00000000-0000-0000-0000-000000000001';
    const assignRes = await fetch(`${baseUrl}/api/v1/admin/work-orders/assign`, {
      method: 'POST',
      headers: {
        'Cookie': `authToken=${resident.cookie}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        reportId: fakeReportId,
        technicianId: '00000000-0000-0000-0000-000000000002',
        priority: 'MEDIUM',
      }),
    });
    assert.strictEqual(assignRes.status, 403);
  });

  it('3. Maintenance Validation: Cannot assign to non-existent technician, duplicate active work orders prevented', async () => {
    const resident = await registerTestUser('res_val');
    const admin = await registerTestUser('admin_val', 'ADMIN');

    // Submit report
    const evidenceId = await stageEvidence(resident.cookie);

    const repRes = await fetch(`${baseUrl}/api/v1/reports`, {
      method: 'POST',
      headers: {
        'Cookie': `authToken=${resident.cookie}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        evidenceId,
        category: FaultCategory.OUTAGE,
        description: 'Pole unlit completely',
        addressText: 'Main Rd, Macche',
      }),
    });
    assert.strictEqual(repRes.status, 201);
    const repData = (await repRes.json()) as any;
    const reportId = repData.data.report.id;

    // Advance to PENDING_VERIFICATION
    await fetch(`${baseUrl}/api/v1/admin/reports/${reportId}/status`, {
      method: 'PATCH',
      headers: {
        'Cookie': `authToken=${admin.cookie}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        newStatus: ReportStatus.PENDING_VERIFICATION,
        remarks: 'Verification check',
      }),
    });

    // Attempt assignment to non-existent technician
    const nonExistentTech = 'ffffffff-ffff-ffff-ffff-ffffffffffff';
    const badTechRes = await fetch(`${baseUrl}/api/v1/admin/work-orders/assign`, {
      method: 'POST',
      headers: {
        'Cookie': `authToken=${admin.cookie}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ reportId, technicianId: nonExistentTech, priority: 'HIGH' }),
    });
    assert.strictEqual(badTechRes.status, 404);

    // Get real technician and assign
    const techRes = await fetch(`${baseUrl}/api/v1/admin/technicians`, {
      method: 'GET',
      headers: {
        'Cookie': `authToken=${admin.cookie}`,
      },
    });
    const techData = (await techRes.json()) as any;
    const realTechId = techData.data.technicians[0].id;

    const firstAssign = await fetch(`${baseUrl}/api/v1/admin/work-orders/assign`, {
      method: 'POST',
      headers: {
        'Cookie': `authToken=${admin.cookie}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ reportId, technicianId: realTechId, priority: 'HIGH' }),
    });
    assert.strictEqual(firstAssign.status, 201);

    // Attempt second active assignment to same report -> should fail
    const dupAssign = await fetch(`${baseUrl}/api/v1/admin/work-orders/assign`, {
      method: 'POST',
      headers: {
        'Cookie': `authToken=${admin.cookie}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ reportId, technicianId: realTechId, priority: 'MEDIUM' }),
    });
    assert.strictEqual(dupAssign.status, 400);
    const dupData = (await dupAssign.json()) as any;
    assert.match(dupData.message || dupData.error?.message, /active work order/i);
  });

  it('4. Concurrency Control: Concurrent work order assignments allow exactly one active work order via row locking', async () => {
    const resident = await registerTestUser('res_conc');
    const admin = await registerTestUser('admin_conc', 'ADMIN');

    const evidenceId = await stageEvidence(resident.cookie);
    const repRes = await fetch(`${baseUrl}/api/v1/reports`, {
      method: 'POST',
      headers: {
        'Cookie': `authToken=${resident.cookie}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        evidenceId,
        category: FaultCategory.EXPOSED_WIRING,
        description: 'Concurrent assignment race check report',
        addressText: 'Tilakwadi 1st Gate, Belagavi',
      }),
    });
    assert.strictEqual(repRes.status, 201);
    const reportId = ((await repRes.json()) as any).data.report.id;

    // Advance to PENDING_VERIFICATION
    const statusRes = await fetch(`${baseUrl}/api/v1/admin/reports/${reportId}/status`, {
      method: 'PATCH',
      headers: {
        'Cookie': `authToken=${admin.cookie}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        newStatus: ReportStatus.PENDING_VERIFICATION,
        remarks: 'Verified for concurrent test',
      }),
    });
    assert.strictEqual(statusRes.status, 200);

    const techRes = await fetch(`${baseUrl}/api/v1/admin/technicians`, {
      method: 'GET',
      headers: { 'Cookie': `authToken=${admin.cookie}` },
    });
    const techs = ((await techRes.json()) as any).data.technicians;
    assert.ok(techs.length >= 2);

    // Fire two concurrent assignments to different technicians for the same reportId
    const [res1, res2] = await Promise.all([
      fetch(`${baseUrl}/api/v1/admin/work-orders/assign`, {
        method: 'POST',
        headers: {
          'Cookie': `authToken=${admin.cookie}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ reportId, technicianId: techs[0].id, priority: 'HIGH' }),
      }),
      fetch(`${baseUrl}/api/v1/admin/work-orders/assign`, {
        method: 'POST',
        headers: {
          'Cookie': `authToken=${admin.cookie}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ reportId, technicianId: techs[1].id, priority: 'HIGH' }),
      }),
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    assert.deepStrictEqual(statuses, [201, 400], 'Concurrent assignment must succeed once (201) and block race (400)');

    const dbCountRes = await pool.query(
      `SELECT COUNT(*)::int AS cnt FROM work_orders WHERE report_id = $1`,
      [reportId]
    );
    assert.strictEqual(dbCountRes.rows[0].cnt, 1, 'Database must contain exactly 1 work order for the report');
  });
});
