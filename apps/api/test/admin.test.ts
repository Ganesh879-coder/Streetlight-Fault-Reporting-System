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

async function registerTestUser(
  email: string,
  role = 'RESIDENT',
  fullName = 'Test Resident'
): Promise<{ cookie: string; userId: string }> {
  const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName,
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
      gpsAccuracyMeters: '8.5',
    },
    {
      fieldName: 'image',
      filename: 'light_fault.png',
      buffer: VALID_PNG_BUFFER,
      contentType: 'image/png',
    }
  );

  const res = await fetch(`${baseUrl}/api/v1/evidence`, {
    method: 'POST',
    headers: {
      'Content-Type': contentType,
      Cookie: `authToken=${cookie}`,
    },
    body,
  });

  const data = await res.json();
  return data.data.evidence.id;
}

async function createTestReport(
  cookie: string,
  category = FaultCategory.OUTAGE,
  description = 'Streetlight fault near Macche market',
  addressText = 'Market Road'
): Promise<any> {
  const evId = await stageValidEvidence(cookie);
  const res = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${cookie}`,
    },
    body: JSON.stringify({
      category,
      description,
      addressText,
      evidenceId: evId,
    }),
  });
  const data = await res.json();
  return data.data.report;
}

test('1. GET /api/v1/admin/stats returns 401 when unauthenticated', async () => {
  const res = await fetch(`${baseUrl}/api/v1/admin/stats`);
  assert.strictEqual(res.status, 401);
});

test('2. GET /api/v1/admin/stats returns 403 when called by a resident', async () => {
  const { cookie: resident } = await registerTestUser('resident.stats@macche.org');
  const res = await fetch(`${baseUrl}/api/v1/admin/stats`, {
    headers: { Cookie: `authToken=${resident}` },
  });
  assert.strictEqual(res.status, 403);
});

test('3. GET /api/v1/admin/stats returns accurate KPI metrics and breakdown', async () => {
  const { cookie: admin } = await registerTestUser('admin.stats@macche.org', 'ADMIN');
  const { cookie: res1 } = await registerTestUser('res1@macche.org');

  // Create an outage and a hazard report
  await createTestReport(res1, FaultCategory.OUTAGE, 'First outage near post office');
  await createTestReport(res1, FaultCategory.EXPOSED_WIRING, 'Exposed wiring danger near transformer');

  const res = await fetch(`${baseUrl}/api/v1/admin/stats`, {
    headers: { Cookie: `authToken=${admin}` },
  });

  assert.strictEqual(res.status, 200);
  const json = await res.json();
  assert.strictEqual(json.success, true);

  const stats = json.data;
  assert.strictEqual(stats.totalReports, 2);
  assert.strictEqual(stats.pendingTriageCount, 2);
  assert.strictEqual(stats.criticalHazardsCount, 1);
  assert.strictEqual(stats.categoryCounts.OUTAGE, 1);
  assert.strictEqual(stats.categoryCounts.EXPOSED_WIRING, 1);
  assert.strictEqual(stats.statusCounts.SUBMITTED, 2);
  assert.ok(Array.isArray(stats.weeklyActivity));
  assert.strictEqual(stats.weeklyActivity.length, 7);
});

test('4. GET /api/v1/admin/reports searches by keyword in report code, description, address, or resident', async () => {
  const { cookie: admin } = await registerTestUser('admin.search@macche.org', 'ADMIN');
  const { cookie: resident } = await registerTestUser('res.search@macche.org', 'RESIDENT', 'Dr. Ramesh Patil');

  await createTestReport(resident, FaultCategory.POLE_DAMAGE, 'Vehicle struck streetlight pole', 'Near Old Bus Stand');
  await createTestReport(resident, FaultCategory.DAY_BURNING, 'Lamp burning in bright afternoon', 'School Road');

  // Search by description keyword "struck"
  const res1 = await fetch(`${baseUrl}/api/v1/admin/reports?search=struck`, {
    headers: { Cookie: `authToken=${admin}` },
  });
  const json1 = await res1.json();
  assert.strictEqual(json1.data.total, 1);
  assert.ok(json1.data.reports[0].description.includes('struck'));

  // Search by resident name "Patil"
  const res2 = await fetch(`${baseUrl}/api/v1/admin/reports?search=Patil`, {
    headers: { Cookie: `authToken=${admin}` },
  });
  const json2 = await res2.json();
  assert.strictEqual(json2.data.total, 2);

  // Search by address keyword "Bus Stand"
  const res3 = await fetch(`${baseUrl}/api/v1/admin/reports?search=Bus%20Stand`, {
    headers: { Cookie: `authToken=${admin}` },
  });
  const json3 = await res3.json();
  assert.strictEqual(json3.data.total, 1);
});

test('5. GET /api/v1/admin/reports filters by single and multiple statuses', async () => {
  const { cookie: admin } = await registerTestUser('admin.filter@macche.org', 'ADMIN');
  const { cookie: resident } = await registerTestUser('res.filter@macche.org');

  const rep1 = await createTestReport(resident, FaultCategory.OUTAGE, 'Report 1');
  await createTestReport(resident, FaultCategory.FLICKERING, 'Report 2');

  // Move rep1 to PENDING_VERIFICATION
  await fetch(`${baseUrl}/api/v1/admin/reports/${rep1.id}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${admin}`,
    },
    body: JSON.stringify({
      newStatus: ReportStatus.PENDING_VERIFICATION,
      remarks: 'Inspected and moved to pending verification.',
    }),
  });

  // Filter single status
  const resSingle = await fetch(
    `${baseUrl}/api/v1/admin/reports?status=${ReportStatus.PENDING_VERIFICATION}`,
    {
      headers: { Cookie: `authToken=${admin}` },
    }
  );
  const jsonSingle = await resSingle.json();
  assert.strictEqual(jsonSingle.data.total, 1);
  assert.strictEqual(jsonSingle.data.reports[0].id, rep1.id);

  // Filter comma-separated statuses
  const resMulti = await fetch(
    `${baseUrl}/api/v1/admin/reports?status=${ReportStatus.SUBMITTED},${ReportStatus.PENDING_VERIFICATION}`,
    {
      headers: { Cookie: `authToken=${admin}` },
    }
  );
  const jsonMulti = await resMulti.json();
  assert.strictEqual(jsonMulti.data.total, 2);
});

test('6. GET /api/v1/admin/reports with allForMap=true returns full list for map rendering', async () => {
  const { cookie: admin } = await registerTestUser('admin.map@macche.org', 'ADMIN');
  const { cookie: resident } = await registerTestUser('res.map@macche.org');

  await createTestReport(resident, FaultCategory.OUTAGE, 'Map Light 1');
  await createTestReport(resident, FaultCategory.BROKEN_FIXTURE, 'Map Light 2');

  const res = await fetch(`${baseUrl}/api/v1/admin/reports?allForMap=true`, {
    headers: { Cookie: `authToken=${admin}` },
  });
  const json = await res.json();
  assert.strictEqual(json.data.reports.length, 2);
  assert.ok(json.data.reports[0].latitude);
  assert.ok(json.data.reports[0].longitude);
});

test('7. POST /api/v1/admin/reports/:id/resolution requires ADMIN auth and valid remarks', async () => {
  const { cookie: resident } = await registerTestUser('res.unauth@macche.org');
  const rep = await createTestReport(resident, FaultCategory.OUTAGE, 'Unauth test');

  // Unauthenticated
  const res1 = await fetch(`${baseUrl}/api/v1/admin/reports/${rep.id}/resolution`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ remarks: 'Completed' }),
  });
  assert.strictEqual(res1.status, 401);

  // Resident forbidden
  const res2 = await fetch(`${baseUrl}/api/v1/admin/reports/${rep.id}/resolution`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${resident}`,
    },
    body: JSON.stringify({ remarks: 'Completed' }),
  });
  assert.strictEqual(res2.status, 403);
});

test('8. POST /api/v1/admin/reports/:id/resolution resolves report without repair photo', async () => {
  const { cookie: admin, userId: adminId } = await registerTestUser('admin.resolve1@macche.org', 'ADMIN', 'Admin Officer');
  const { cookie: resident } = await registerTestUser('res.resolve1@macche.org');
  const rep = await createTestReport(resident, FaultCategory.OUTAGE, 'Outage to resolve');

  // Advance report to VERIFIED first
  await fetch(`${baseUrl}/api/v1/admin/reports/${rep.id}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${admin}`,
    },
    body: JSON.stringify({
      newStatus: ReportStatus.PENDING_VERIFICATION,
      remarks: 'Verified fault on site.',
    }),
  });

  const res = await fetch(`${baseUrl}/api/v1/admin/reports/${rep.id}/resolution`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${admin}`,
    },
    body: JSON.stringify({
      remarks: 'Replaced burnt 60W LED fixture. Luminaire operational.',
    }),
  });

  assert.strictEqual(res.status, 200);
  const json = await res.json();
  assert.strictEqual(json.success, true);
  const resolvedRep = json.data.report;

  assert.strictEqual(resolvedRep.status, ReportStatus.RESOLVED);
  assert.ok(resolvedRep.resolvedAt);
  assert.strictEqual(resolvedRep.resolvedBy, adminId);
  assert.strictEqual(resolvedRep.resolutionNotes, 'Replaced burnt 60W LED fixture. Luminaire operational.');

  // Check status history
  const lastHistory = resolvedRep.statusHistory[resolvedRep.statusHistory.length - 1];
  assert.strictEqual(lastHistory.newStatus, ReportStatus.RESOLVED);
  assert.ok(lastHistory.remarks.includes('Replaced burnt 60W LED fixture'));
});

test('9. POST /api/v1/admin/reports/:id/resolution resolves report WITH repair photographic evidence', async () => {
  const { cookie: admin } = await registerTestUser('admin.resolve2@macche.org', 'ADMIN');
  const { cookie: resident } = await registerTestUser('res.resolve2@macche.org');
  const rep = await createTestReport(resident, FaultCategory.OUTAGE, 'Light outage with repair photo');

  // Advance report to VERIFIED
  await fetch(`${baseUrl}/api/v1/admin/reports/${rep.id}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${admin}`,
    },
    body: JSON.stringify({
      newStatus: ReportStatus.PENDING_VERIFICATION,
      remarks: 'Verified fault.',
    }),
  });

  // Stage repair photo evidence uploaded by technician/admin
  const repairEvidenceId = await stageValidEvidence(admin);

  const res = await fetch(`${baseUrl}/api/v1/admin/reports/${rep.id}/resolution`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${admin}`,
    },
    body: JSON.stringify({
      remarks: 'Technician completed replacement with new ballast and photocell sensor.',
      repairEvidenceId,
    }),
  });

  assert.strictEqual(res.status, 200);
  const json = await res.json();
  const resolvedRep = json.data.report;

  assert.strictEqual(resolvedRep.status, ReportStatus.RESOLVED);
  assert.strictEqual(resolvedRep.repairEvidenceId, repairEvidenceId);
  assert.ok(resolvedRep.repairImageUrl);
  assert.ok(resolvedRep.repairSha256Hash);

  // Verify images array contains both INITIAL_REPORT and REPAIR_EVIDENCE
  assert.ok(resolvedRep.images);
  assert.strictEqual(resolvedRep.images.length, 2);

  const initialImg = resolvedRep.images.find((img: any) => img.imageType === 'INITIAL_REPORT');
  const repairImg = resolvedRep.images.find((img: any) => img.imageType === 'REPAIR_EVIDENCE');

  assert.ok(initialImg, 'INITIAL_REPORT image present');
  assert.ok(repairImg, 'REPAIR_EVIDENCE image present');
  assert.ok(initialImg.imageUrl.includes('/image'));
  assert.ok(repairImg.imageUrl.includes(repairEvidenceId));

  // Verify streamed repair image endpoint is accessible
  const streamRes = await fetch(`${baseUrl}${repairImg.imageUrl}`, {
    headers: { Cookie: `authToken=${admin}` },
  });
  assert.strictEqual(streamRes.status, 200);
  assert.strictEqual(streamRes.headers.get('content-type'), 'image/png');
});
