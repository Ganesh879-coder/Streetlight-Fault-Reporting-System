import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert';
import http from 'http';
import crypto from 'crypto';
import { createApp } from '../src/app.js';
import { pool } from '../src/database/pool.js';
import { UserRole, FaultCategory, ReportStatus } from '@streetlight-care/shared';

let server: http.Server;
let baseUrl: string;

const VALID_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

before(async () => {
  const app = createApp();
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as { port: number };
  baseUrl = `http://localhost:${address.port}`;
});

after(async () => {
  server.close();
  await pool.end();
});

beforeEach(async () => {
  await pool.query('DELETE FROM audit_logs;');
  await pool.query('DELETE FROM status_history;');
  await pool.query('DELETE FROM images;');
  await pool.query('DELETE FROM reports;');
  await pool.query('DELETE FROM evidence_uploads;');
  await pool.query('DELETE FROM sessions;');
  await pool.query('DELETE FROM users;');
});

function getAuthCookie(res: Response): string | null {
  const cookieHeader = res.headers.get('set-cookie');
  if (!cookieHeader) return null;
  const match = cookieHeader.match(/authToken=([^;]+)/);
  return match ? match[1] : null;
}

async function registerTestUser(email: string, role = 'RESIDENT'): Promise<{ cookie: string; userId: string }> {
  const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Test User',
      email,
      password: 'Password123!',
    }),
  });
  const cookie = getAuthCookie(res);
  const data = await res.json();
  const userId = data.data.user.id;

  if (role === 'ADMIN') {
    await pool.query('UPDATE users SET role = $1 WHERE id = $2', [UserRole.ADMIN, userId]);
  }

  return { cookie: cookie!, userId };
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

async function stageValidEvidence(cookie: string): Promise<string> {
  const { body, contentType } = buildMultipartPayload(
    {
      latitude: '15.8617',
      longitude: '74.4578',
      gpsAccuracyMeters: '4.2',
      clientCapturedAt: new Date().toISOString(),
    },
    { fieldName: 'image', filename: 'evidence.png', buffer: VALID_PNG_BUFFER, contentType: 'image/png' }
  );

  const res = await fetch(`${baseUrl}/api/v1/evidence`, {
    method: 'POST',
    headers: {
      'Content-Type': contentType,
      Cookie: `authToken=${cookie}`,
    },
    body,
  });

  assert.strictEqual(res.status, 201);
  const json = await res.json();
  return json.data.evidence.id;
}

test('1. Unauthenticated report creation is rejected with 401', async () => {
  const res = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      category: FaultCategory.OUTAGE,
      description: 'Streetlight is completely dark.',
      evidenceId: '11111111-1111-1111-1111-111111111111',
    }),
  });

  assert.strictEqual(res.status, 401);
  const json = await res.json();
  assert.strictEqual(json.error.code, 'UNAUTHENTICATED');
});

test('2. A resident can create a report using their own valid staged evidence', async () => {
  const { cookie } = await registerTestUser('resident.reporter@macche.org');
  const evidenceId = await stageValidEvidence(cookie);

  const res = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${cookie}`,
    },
    body: JSON.stringify({
      category: FaultCategory.OUTAGE,
      description: 'Streetlight pole #12 on Macche Main road is completely unlit.',
      evidenceId,
      addressText: 'Near Ganesh Temple, Macche',
    }),
  });

  assert.strictEqual(res.status, 201);
  const json = await res.json();
  assert.strictEqual(json.success, true);
  assert.ok(json.data.report.id);
  assert.strictEqual(json.data.report.category, FaultCategory.OUTAGE);
  assert.strictEqual(json.data.report.evidenceId, evidenceId);
  assert.strictEqual(json.data.report.status, ReportStatus.SUBMITTED);
  assert.strictEqual(json.data.report.latitude, 15.8617);
  assert.strictEqual(json.data.report.longitude, 74.4578);
});

test('3. A unique report code is generated adhering to SLC-YYYY-XXXXXX convention', async () => {
  const { cookie } = await registerTestUser('reportcode.test@macche.org');
  const evidenceId = await stageValidEvidence(cookie);

  const res = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${cookie}`,
    },
    body: JSON.stringify({
      category: FaultCategory.FLICKERING,
      description: 'Lamp fixture constantly flickers between dusk and dawn.',
      evidenceId,
    }),
  });

  assert.strictEqual(res.status, 201);
  const json = await res.json();
  const reportCode = json.data.report.reportCode;
  const currentYear = new Date().getFullYear();
  assert.match(reportCode, new RegExp(`^SLC-${currentYear}-\\d{6}$`));
});

test('4. Initial status is strictly SUBMITTED (no fake AI review claims)', async () => {
  const { cookie } = await registerTestUser('status.initial@macche.org');
  const evidenceId = await stageValidEvidence(cookie);

  const res = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${cookie}`,
    },
    body: JSON.stringify({
      category: FaultCategory.BROKEN_FIXTURE,
      description: 'Glass cover is shattered and bulb is hanging loosely.',
      evidenceId,
    }),
  });

  assert.strictEqual(res.status, 201);
  const json = await res.json();
  assert.strictEqual(json.data.report.status, ReportStatus.SUBMITTED);
});

test('5. Report and initial status_history entry are committed atomically together', async () => {
  const { cookie, userId } = await registerTestUser('atomic.history@macche.org');
  const evidenceId = await stageValidEvidence(cookie);

  const res = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${cookie}`,
    },
    body: JSON.stringify({
      category: FaultCategory.DAY_BURNING,
      description: 'Streetlight burns brightly throughout midday hours.',
      evidenceId,
    }),
  });

  const json = await res.json();
  const reportId = json.data.report.id;

  const historyRes = await pool.query('SELECT * FROM status_history WHERE report_id = $1', [reportId]);
  assert.strictEqual(historyRes.rows.length, 1);
  assert.strictEqual(historyRes.rows[0].new_status, 'SUBMITTED');
  assert.strictEqual(historyRes.rows[0].old_status, null);
  assert.strictEqual(historyRes.rows[0].changed_by, userId);
});

test('6. The same evidence cannot be attached to multiple reports (409 Conflict)', async () => {
  const { cookie } = await registerTestUser('double.attach@macche.org');
  const evidenceId = await stageValidEvidence(cookie);

  // First submission succeeds
  const res1 = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${cookie}`,
    },
    body: JSON.stringify({
      category: FaultCategory.POLE_DAMAGE,
      description: 'Pole hit by heavy vehicle and leans dangerously.',
      evidenceId,
    }),
  });
  assert.strictEqual(res1.status, 201);

  // Second submission with exact same evidence must fail with 409
  const res2 = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${cookie}`,
    },
    body: JSON.stringify({
      category: FaultCategory.EXPOSED_WIRING,
      description: 'Second report attempting to reuse attached evidence.',
      evidenceId,
    }),
  });

  assert.strictEqual(res2.status, 409);
  const json2 = await res2.json();
  assert.strictEqual(json2.error.code, 'EVIDENCE_ALREADY_ATTACHED');
});

test('7. Expired evidence is rejected with 400 Bad Request', async () => {
  const { cookie } = await registerTestUser('expired.evidence@macche.org');
  const evidenceId = await stageValidEvidence(cookie);

  // Manually backdate expiration in DB to simulate expired staging TTL
  await pool.query("UPDATE evidence_uploads SET expires_at = NOW() - INTERVAL '1 hour' WHERE id = $1", [evidenceId]);

  const res = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${cookie}`,
    },
    body: JSON.stringify({
      category: FaultCategory.OUTAGE,
      description: 'Report with expired photo evidence.',
      evidenceId,
    }),
  });

  assert.strictEqual(res.status, 400);
  const json = await res.json();
  assert.strictEqual(json.error.code, 'EVIDENCE_EXPIRED');
});

test('8. Another resident cannot attach evidence belonging to a different user (403 Forbidden)', async () => {
  const { cookie: resident1 } = await registerTestUser('user1@macche.org');
  const { cookie: resident2 } = await registerTestUser('user2@macche.org');

  // Resident 1 stages evidence
  const evidenceId = await stageValidEvidence(resident1);

  // Resident 2 attempts to claim Resident 1's evidence
  const res = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${resident2}`,
    },
    body: JSON.stringify({
      category: FaultCategory.OUTAGE,
      description: 'Attempting to attach another resident evidence.',
      evidenceId,
    }),
  });

  assert.strictEqual(res.status, 403);
  const json = await res.json();
  assert.strictEqual(json.error.code, 'EVIDENCE_NOT_OWNED');
});

test('9. Client-supplied owner fields cannot override authenticated session user', async () => {
  const { cookie, userId } = await registerTestUser('tamper.owner@macche.org');
  const evidenceId = await stageValidEvidence(cookie);

  const res = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${cookie}`,
    },
    body: JSON.stringify({
      category: FaultCategory.OUTAGE,
      description: 'Valid description of dark lamp.',
      evidenceId,
      userId: '00000000-0000-0000-0000-000000000000', // Attempted override
    }),
  });

  assert.strictEqual(res.status, 201);
  const json = await res.json();
  assert.strictEqual(json.data.report.userId, userId);
});

test('10. Invalid category and description are rejected with validation errors', async () => {
  const { cookie } = await registerTestUser('invalid.input@macche.org');
  const evidenceId = await stageValidEvidence(cookie);

  const res = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${cookie}`,
    },
    body: JSON.stringify({
      category: 'INVALID_CATEGORY',
      description: 'Bad', // too short (<5)
      evidenceId,
    }),
  });

  assert.strictEqual(res.status, 400);
  const json = await res.json();
  assert.strictEqual(json.error.code, 'VALIDATION_ERROR');
});

test('11. Missing or non-existent evidence IDs are rejected', async () => {
  const { cookie } = await registerTestUser('missing.evidence@macche.org');

  const res = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${cookie}`,
    },
    body: JSON.stringify({
      category: FaultCategory.OUTAGE,
      description: 'Report attempting submission with non-existent evidence.',
      evidenceId: 'e0000000-0000-0000-0000-000000000000',
    }),
  });

  assert.strictEqual(res.status, 404);
  const json = await res.json();
  assert.strictEqual(json.error.code, 'EVIDENCE_NOT_FOUND');
});

test('12. Transaction rollback leaves no partial report when failure occurs', async () => {
  const { cookie } = await registerTestUser('rollback.test@macche.org');
  const initialReportsCount = (await pool.query('SELECT COUNT(*)::int as count FROM reports')).rows[0].count;

  // Attempt invalid submission (e.g. non-existent evidence)
  await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${cookie}`,
    },
    body: JSON.stringify({
      category: FaultCategory.OUTAGE,
      description: 'Will fail rollback check.',
      evidenceId: '99999999-9999-9999-9999-999999999999',
    }),
  });

  const finalReportsCount = (await pool.query('SELECT COUNT(*)::int as count FROM reports')).rows[0].count;
  assert.strictEqual(finalReportsCount, initialReportsCount);
});

test('13. Concurrent submissions generate unique report codes without collision', async () => {
  const { cookie } = await registerTestUser('concurrent.user@macche.org');
  
  // Stage 3 separate evidence items
  const ev1 = await stageValidEvidence(cookie);
  const ev2 = await stageValidEvidence(cookie);
  const ev3 = await stageValidEvidence(cookie);

  const submit = (evId: string, desc: string) =>
    fetch(`${baseUrl}/api/v1/reports`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `authToken=${cookie}`,
      },
      body: JSON.stringify({
        category: FaultCategory.OUTAGE,
        description: desc,
        evidenceId: evId,
      }),
    });

  const [res1, res2, res3] = await Promise.all([
    submit(ev1, 'Parallel submission #1'),
    submit(ev2, 'Parallel submission #2'),
    submit(ev3, 'Parallel submission #3'),
  ]);

  assert.strictEqual(res1.status, 201);
  assert.strictEqual(res2.status, 201);
  assert.strictEqual(res3.status, 201);

  const j1 = await res1.json();
  const j2 = await res2.json();
  const j3 = await res3.json();

  const codes = [j1.data.report.reportCode, j2.data.report.reportCode, j3.data.report.reportCode];
  const uniqueCodes = new Set(codes);
  assert.strictEqual(uniqueCodes.size, 3, 'All concurrent report codes must be unique');
});

test('14. Residents can list their own reports via GET /api/v1/reports/my', async () => {
  const { cookie } = await registerTestUser('myreports.list@macche.org');
  const ev = await stageValidEvidence(cookie);

  await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${cookie}`,
    },
    body: JSON.stringify({
      category: FaultCategory.OUTAGE,
      description: 'Streetlight out near school.',
      evidenceId: ev,
    }),
  });

  const res = await fetch(`${baseUrl}/api/v1/reports/my`, {
    headers: { Cookie: `authToken=${cookie}` },
  });

  assert.strictEqual(res.status, 200);
  const json = await res.json();
  assert.strictEqual(json.success, true);
  assert.strictEqual(json.data.total, 1);
  assert.strictEqual(json.data.reports[0].description, 'Streetlight out near school.');
});

test('15. Residents cannot retrieve another resident report (403 Forbidden)', async () => {
  const { cookie: residentA } = await registerTestUser('resident.a@macche.org');
  const { cookie: residentB } = await registerTestUser('resident.b@macche.org');

  const evA = await stageValidEvidence(residentA);
  const createRes = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${residentA}`,
    },
    body: JSON.stringify({
      category: FaultCategory.OUTAGE,
      description: 'Resident A private report.',
      evidenceId: evA,
    }),
  });
  const repA = (await createRes.json()).data.report;

  // Resident B attempts to get Resident A's report
  const res = await fetch(`${baseUrl}/api/v1/reports/${repA.id}`, {
    headers: { Cookie: `authToken=${residentB}` },
  });

  assert.strictEqual(res.status, 403);
  const json = await res.json();
  assert.strictEqual(json.error.code, 'FORBIDDEN');
});

test('16. Residents cannot list all reports (blocked from admin routes: 403 Forbidden)', async () => {
  const { cookie: resident } = await registerTestUser('blocked.resident@macche.org');

  const res = await fetch(`${baseUrl}/api/v1/admin/reports`, {
    headers: { Cookie: `authToken=${resident}` },
  });

  assert.strictEqual(res.status, 403);
  const json = await res.json();
  assert.strictEqual(json.error.code, 'FORBIDDEN');
});

test('17. Residents cannot update report statuses (403 Forbidden)', async () => {
  const { cookie: resident } = await registerTestUser('cannot.update@macche.org');
  const ev = await stageValidEvidence(resident);

  const createRes = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${resident}`,
    },
    body: JSON.stringify({
      category: FaultCategory.OUTAGE,
      description: 'Report to test unauthorized update.',
      evidenceId: ev,
    }),
  });
  const reportId = (await createRes.json()).data.report.id;

  const res = await fetch(`${baseUrl}/api/v1/admin/reports/${reportId}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${resident}`,
    },
    body: JSON.stringify({
      newStatus: ReportStatus.RESOLVED,
      remarks: 'Resident trying to mark own report resolved',
    }),
  });

  assert.strictEqual(res.status, 403);
});

test('18. Authorized administrators can list reports via GET /api/v1/admin/reports', async () => {
  const { cookie: resident } = await registerTestUser('citizen.filer@macche.org');
  const { cookie: admin } = await registerTestUser('admin.reviewer@macche.org', 'ADMIN');

  const ev = await stageValidEvidence(resident);
  await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${resident}`,
    },
    body: JSON.stringify({
      category: FaultCategory.OUTAGE,
      description: 'Report visible to admin queue.',
      evidenceId: ev,
    }),
  });

  const res = await fetch(`${baseUrl}/api/v1/admin/reports`, {
    headers: { Cookie: `authToken=${admin}` },
  });

  assert.strictEqual(res.status, 200);
  const json = await res.json();
  assert.ok(json.data.total >= 1);
  assert.ok(json.data.reports.some((r: any) => r.description === 'Report visible to admin queue.'));
});

test('19. Authorized administrators can update report status with permitted transitions', async () => {
  const { cookie: resident } = await registerTestUser('resident.transition@macche.org');
  const { cookie: admin } = await registerTestUser('admin.transition@macche.org', 'ADMIN');

  const ev = await stageValidEvidence(resident);
  const createRes = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${resident}`,
    },
    body: JSON.stringify({
      category: FaultCategory.OUTAGE,
      description: 'Report undergoing administrative verification.',
      evidenceId: ev,
    }),
  });
  const reportId = (await createRes.json()).data.report.id;

  // SUBMITTED -> PENDING_VERIFICATION
  const updateRes = await fetch(`${baseUrl}/api/v1/admin/reports/${reportId}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${admin}`,
    },
    body: JSON.stringify({
      newStatus: ReportStatus.PENDING_VERIFICATION,
      remarks: 'Ward officer assigned to inspect site.',
    }),
  });

  assert.strictEqual(updateRes.status, 200);
  const updatedJson = await updateRes.json();
  assert.strictEqual(updatedJson.data.report.status, ReportStatus.PENDING_VERIFICATION);
});

test('20. Invalid status transitions are rejected with 400', async () => {
  const { cookie: resident } = await registerTestUser('resident.invalidflow@macche.org');
  const { cookie: admin } = await registerTestUser('admin.invalidflow@macche.org', 'ADMIN');

  const ev = await stageValidEvidence(resident);
  const createRes = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${resident}`,
    },
    body: JSON.stringify({
      category: FaultCategory.OUTAGE,
      description: 'Report attempting invalid status jump.',
      evidenceId: ev,
    }),
  });
  const reportId = (await createRes.json()).data.report.id;

  // SUBMITTED cannot jump directly to RESOLVED without verification or repair
  const updateRes = await fetch(`${baseUrl}/api/v1/admin/reports/${reportId}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${admin}`,
    },
    body: JSON.stringify({
      newStatus: ReportStatus.RESOLVED,
      remarks: 'Attempted jump directly to RESOLVED from SUBMITTED',
    }),
  });

  assert.strictEqual(updateRes.status, 400);
  const json = await updateRes.json();
  assert.strictEqual(json.error.code, 'INVALID_STATUS_TRANSITION');
});

test('21. Every successful status change produces a history record in status_history', async () => {
  const { cookie: resident } = await registerTestUser('resident.historylog@macche.org');
  const { cookie: admin } = await registerTestUser('admin.historylog@macche.org', 'ADMIN');

  const ev = await stageValidEvidence(resident);
  const createRes = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${resident}`,
    },
    body: JSON.stringify({
      category: FaultCategory.FLICKERING,
      description: 'Report tracking timeline history.',
      evidenceId: ev,
    }),
  });
  const reportId = (await createRes.json()).data.report.id;

  // Transition 1: SUBMITTED -> PENDING_VERIFICATION
  await fetch(`${baseUrl}/api/v1/admin/reports/${reportId}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${admin}`,
    },
    body: JSON.stringify({
      newStatus: ReportStatus.PENDING_VERIFICATION,
      remarks: 'Assigned to field technician for verification.',
    }),
  });

  // Transition 2: PENDING_VERIFICATION -> VERIFIED
  await fetch(`${baseUrl}/api/v1/admin/reports/${reportId}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${admin}`,
    },
    body: JSON.stringify({
      newStatus: ReportStatus.VERIFIED,
      remarks: 'Technician confirmed broken driver module on pole.',
    }),
  });

  // Resident inspects report timeline
  const detailRes = await fetch(`${baseUrl}/api/v1/reports/${reportId}`, {
    headers: { Cookie: `authToken=${resident}` },
  });

  assert.strictEqual(detailRes.status, 200);
  const detailJson = await detailRes.json();
  const timeline = detailJson.data.report.statusHistory;

  assert.strictEqual(timeline.length, 3);
  assert.strictEqual(timeline[0].newStatus, 'SUBMITTED');
  assert.strictEqual(timeline[1].newStatus, 'PENDING_VERIFICATION');
  assert.strictEqual(timeline[2].newStatus, 'VERIFIED');
});

test('22. Existing evidence retrieval permissions still work for attached reports', async () => {
  const { cookie } = await registerTestUser('evidence.persist@macche.org');
  const ev = await stageValidEvidence(cookie);

  const createRes = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${cookie}`,
    },
    body: JSON.stringify({
      category: FaultCategory.OUTAGE,
      description: 'Report with persistent image.',
      evidenceId: ev,
    }),
  });
  assert.strictEqual(createRes.status, 201);

  // Verify image stream remains accessible via authenticated session
  const imageRes = await fetch(`${baseUrl}/api/v1/evidence/${ev}/image`, {
    headers: { Cookie: `authToken=${cookie}` },
  });
  assert.strictEqual(imageRes.status, 200);
});

test('23. Existing health and auth endpoints remain unaffected', async () => {
  const healthRes = await fetch(`${baseUrl}/api/v1/health`);
  assert.strictEqual(healthRes.status, 200);
  const json = await healthRes.json();
  assert.strictEqual(json.data.services.database.status, 'connected');
});
