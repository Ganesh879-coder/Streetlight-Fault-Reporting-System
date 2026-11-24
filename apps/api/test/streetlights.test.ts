import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert';
import http from 'http';
import { createApp } from '../src/app.js';
import { pool } from '../src/database/pool.js';
import {
  StreetlightStatus,
  FaultCategory,
  ReportStatus,
  STREETLIGHT_STATUS_META,
} from '@streetlight-care/shared';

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
  // Reset streetlights verified_operational_status to UNKNOWN
  await pool.query("UPDATE streetlights SET verified_operational_status = 'UNKNOWN';");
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
    await pool.query("UPDATE users SET role = 'ADMIN' WHERE id = $1", [userId]);
  }

  return { cookie: cookie!, userId };
}

async function uploadTestEvidence(
  cookie: string,
  latitude = 15.8617,
  longitude = 74.4578
): Promise<string> {
  const boundary = '----WebKitFormBoundary7MA4YWxkTrZu0gW';
  let body = '';
  body += `--${boundary}\r\n`;
  body += `Content-Disposition: form-data; name="latitude"\r\n\r\n${latitude}\r\n`;
  body += `--${boundary}\r\n`;
  body += `Content-Disposition: form-data; name="longitude"\r\n\r\n${longitude}\r\n`;
  body += `--${boundary}\r\n`;
  body += `Content-Disposition: form-data; name="accuracy"\r\n\r\n5.0\r\n`;
  body += `--${boundary}\r\n`;
  body += `Content-Disposition: form-data; name="capturedAt"\r\n\r\n${new Date().toISOString()}\r\n`;
  body += `--${boundary}\r\n`;
  body += `Content-Disposition: form-data; name="image"; filename="streetlight.png"\r\n`;
  body += `Content-Type: image/png\r\n\r\n`;

  const payload = Buffer.concat([
    Buffer.from(body, 'utf-8'),
    VALID_PNG_BUFFER,
    Buffer.from(`\r\n--${boundary}--\r\n`, 'utf-8'),
  ]);

  const res = await fetch(`${baseUrl}/api/v1/evidence`, {
    method: 'POST',
    headers: {
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
      Cookie: `authToken=${cookie}`,
    },
    body: payload,
  });

  const json = await res.json();
  assert.strictEqual(res.status, 201, `Evidence upload failed: ${JSON.stringify(json)}`);
  return json.data.evidence.id;
}

test('1. GET /api/v1/streetlights is publicly accessible and returns registered assets with coordinates', async () => {
  const res = await fetch(`${baseUrl}/api/v1/streetlights`);
  assert.strictEqual(res.status, 200);
  const json = await res.json();

  assert.strictEqual(json.success, true);
  assert(Array.isArray(json.data.streetlights));
  assert(json.data.streetlights.length >= 15);

  // Check structure of first streetlight
  const sl = json.data.streetlights[0];
  assert(sl.id);
  assert(sl.poleNumber);
  assert(sl.locality);
  assert.strictEqual(typeof sl.latitude, 'number');
  assert.strictEqual(typeof sl.longitude, 'number');
  assert(sl.latitude >= 15.70 && sl.latitude <= 16.10);
  assert(sl.longitude >= 74.30 && sl.longitude <= 74.70);

  // Initial state without complaints must be UNKNOWN (Gray)
  assert.strictEqual(sl.status, StreetlightStatus.UNKNOWN);
  assert.strictEqual(STREETLIGHT_STATUS_META[sl.status as StreetlightStatus].color, 'gray');

  // Check stats counters
  const stats = json.data.stats;
  assert(stats);
  assert.strictEqual(stats.totalStreetlights, json.data.streetlights.length);
  assert.strictEqual(stats.unknownCount, json.data.streetlights.length);
  assert.strictEqual(stats.faultReportedCount, 0);
  assert.strictEqual(stats.pendingCount, 0);
  assert.strictEqual(stats.inProgressCount, 0);
  assert.strictEqual(stats.solvedCount, 0);
});

test('2. Submitting a complaint near a streetlight automatically links and updates status to FAULT_REPORTED (Red)', async () => {
  const { cookie: resident } = await registerTestUser('resident.sl1@macche.org');
  // Upload evidence at VTU Main Gate (Macche pole SL-BGV-MCH-001 at 15.8617, 74.4578)
  const evidenceId = await uploadTestEvidence(resident, 15.8617, 74.4578);

  const reportRes = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${resident}`,
    },
    body: JSON.stringify({
      category: FaultCategory.OUTAGE,
      description: 'Streetlight pole outside VTU main gate is dead.',
      evidenceId,
    }),
  });

  const reportJson = await reportRes.json();
  assert.strictEqual(reportRes.status, 201);
  assert(reportJson.data.report.id);

  // Verify the streetlight now has status FAULT_REPORTED (Red)
  const slRes = await fetch(`${baseUrl}/api/v1/streetlights`);
  const slJson = await slRes.json();
  const vtuPole = slJson.data.streetlights.find((s: any) => s.poleNumber === 'SL-BGV-MCH-001');

  assert(vtuPole);
  assert.strictEqual(vtuPole.status, StreetlightStatus.FAULT_REPORTED);
  assert.strictEqual(STREETLIGHT_STATUS_META[vtuPole.status as StreetlightStatus].color, 'red');
  assert.strictEqual(vtuPole.activeReportId, reportJson.data.report.id);
  assert.strictEqual(vtuPole.faultCategory, FaultCategory.OUTAGE);

  // Check dashboard counter updated
  assert.strictEqual(slJson.data.stats.faultReportedCount, 1);
});

test('3. Complaint status workflow transitions automatically update streetlight marker colors', async () => {
  const { cookie: resident } = await registerTestUser('res.workflow@macche.org');
  const { cookie: admin } = await registerTestUser('admin.workflow@macche.org', 'ADMIN');

  // Submit report at Tilakwadi Congress Road (SL-BGV-TLK-001 at 15.8425, 74.5085)
  const evidenceId = await uploadTestEvidence(resident, 15.8425, 74.5085);
  const reportRes = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${resident}`,
    },
    body: JSON.stringify({
      category: FaultCategory.FLICKERING,
      description: 'Dangerous flickering light on Congress road.',
      evidenceId,
    }),
  });
  const report = (await reportRes.json()).data.report;

  // Step 1: Status is SUBMITTED -> Marker is FAULT_REPORTED (Red)
  let slList = (await (await fetch(`${baseUrl}/api/v1/streetlights`)).json()).data.streetlights;
  let tlkPole = slList.find((s: any) => s.poleNumber === 'SL-BGV-TLK-001');
  assert.strictEqual(tlkPole.status, StreetlightStatus.FAULT_REPORTED);
  assert.strictEqual(STREETLIGHT_STATUS_META[tlkPole.status as StreetlightStatus].color, 'red');

  // Step 2: Admin transitions to PENDING_VERIFICATION -> Marker is PENDING (Yellow)
  const patchPending = await fetch(`${baseUrl}/api/v1/admin/reports/${report.id}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${admin}`,
    },
    body: JSON.stringify({
      newStatus: ReportStatus.PENDING_VERIFICATION,
      remarks: 'Scheduled for technician field inspection.',
    }),
  });
  assert.strictEqual(patchPending.status, 200);

  slList = (await (await fetch(`${baseUrl}/api/v1/streetlights`)).json()).data.streetlights;
  tlkPole = slList.find((s: any) => s.poleNumber === 'SL-BGV-TLK-001');
  assert.strictEqual(tlkPole.status, StreetlightStatus.PENDING);
  assert.strictEqual(STREETLIGHT_STATUS_META[tlkPole.status as StreetlightStatus].color, 'yellow');

  // Step 3: Admin transitions to IN_PROGRESS -> Marker is IN_PROGRESS (Blue)
  const patchInProgress = await fetch(`${baseUrl}/api/v1/admin/reports/${report.id}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${admin}`,
    },
    body: JSON.stringify({
      newStatus: ReportStatus.IN_PROGRESS,
      remarks: 'Lineman crew on-site replacing LED ballast.',
    }),
  });
  assert.strictEqual(patchInProgress.status, 200);

  slList = (await (await fetch(`${baseUrl}/api/v1/streetlights`)).json()).data.streetlights;
  tlkPole = slList.find((s: any) => s.poleNumber === 'SL-BGV-TLK-001');
  assert.strictEqual(tlkPole.status, StreetlightStatus.IN_PROGRESS);
  assert.strictEqual(STREETLIGHT_STATUS_META[tlkPole.status as StreetlightStatus].color, 'blue');

  // Step 4: Admin resolves the complaint -> Marker is SOLVED (Green)
  const resolveRes = await fetch(`${baseUrl}/api/v1/admin/reports/${report.id}/resolution`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${admin}`,
    },
    body: JSON.stringify({
      remarks: 'Replaced 70W driver. Luminaire fully tested and working.',
    }),
  });
  assert.strictEqual(resolveRes.status, 200);

  slList = (await (await fetch(`${baseUrl}/api/v1/streetlights`)).json()).data.streetlights;
  tlkPole = slList.find((s: any) => s.poleNumber === 'SL-BGV-TLK-001');
  assert.strictEqual(tlkPole.status, StreetlightStatus.SOLVED);
  assert.strictEqual(STREETLIGHT_STATUS_META[tlkPole.status as StreetlightStatus].color, 'green');
});

test('4. Map filters by status and locality work accurately', async () => {
  const { cookie: resident } = await registerTestUser('res.filter@macche.org');
  // Add a complaint for Macche
  const ev1 = await uploadTestEvidence(resident, 15.8617, 74.4578);
  await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: `authToken=${resident}` },
    body: JSON.stringify({
      category: FaultCategory.OUTAGE,
      description: 'Dark area at VTU gate.',
      evidenceId: ev1,
    }),
  });

  // Filter: Locality = Macche
  const maccheRes = await fetch(`${baseUrl}/api/v1/streetlights?locality=Macche`);
  const maccheJson = await maccheRes.json();
  assert.strictEqual(maccheJson.success, true);
  assert(maccheJson.data.streetlights.length >= 4);
  for (const sl of maccheJson.data.streetlights) {
    assert.strictEqual(sl.locality, 'Macche');
  }

  // Filter: Locality = Tilakwadi
  const tlkRes = await fetch(`${baseUrl}/api/v1/streetlights?locality=Tilakwadi`);
  const tlkJson = await tlkRes.json();
  assert(tlkJson.data.streetlights.length >= 3);
  for (const sl of tlkJson.data.streetlights) {
    assert.strictEqual(sl.locality, 'Tilakwadi');
  }

  // Filter: Status = FAULT_REPORTED
  const faultRes = await fetch(`${baseUrl}/api/v1/streetlights?status=FAULT_REPORTED`);
  const faultJson = await faultRes.json();
  assert.strictEqual(faultJson.data.streetlights.length, 1);
  assert.strictEqual(faultJson.data.streetlights[0].poleNumber, 'SL-BGV-MCH-001');
});

test('5. Authorization: Residents cannot update streetlight status (403 Forbidden), Admins can', async () => {
  const { cookie: resident } = await registerTestUser('resident.auth@macche.org');
  const { cookie: admin } = await registerTestUser('admin.auth@macche.org', 'ADMIN');

  // Find a streetlight
  const slList = (await (await fetch(`${baseUrl}/api/v1/streetlights`)).json()).data.streetlights;
  const targetId = slList[0].id;

  // Unauthenticated -> 401
  const unauthRes = await fetch(`${baseUrl}/api/v1/streetlights/${targetId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: StreetlightStatus.SOLVED, remarks: 'Unauthorized attempt' }),
  });
  assert.strictEqual(unauthRes.status, 401);

  // Resident -> 403 Forbidden
  const residentRes = await fetch(`${baseUrl}/api/v1/streetlights/${targetId}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${resident}`,
    },
    body: JSON.stringify({ status: StreetlightStatus.SOLVED, remarks: 'Resident trying to override' }),
  });
  assert.strictEqual(residentRes.status, 403);

  // Admin -> 200 OK
  const adminRes = await fetch(`${baseUrl}/api/v1/streetlights/${targetId}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${admin}`,
    },
    body: JSON.stringify({ status: StreetlightStatus.SOLVED, remarks: 'Verified by municipal admin' }),
  });
  assert.strictEqual(adminRes.status, 200);
  const updated = (await adminRes.json()).data.streetlight;
  assert.strictEqual(updated.status, StreetlightStatus.SOLVED);
});
