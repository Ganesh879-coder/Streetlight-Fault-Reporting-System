import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert';
import http from 'http';
import { createApp } from '../src/app.js';
import { pool } from '../src/database/pool.js';
import { FaultCategory, ReportStatus } from '@streetlight-care/shared';

let server: http.Server;
let baseUrl = '';

const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41,
  0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
  0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

before(async () => {
  const app = createApp();
  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  server.close();
});

beforeEach(async () => {
  await pool.query('DELETE FROM notifications;');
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
      fullName: 'Resident Tester',
      email,
      password: 'Password123!',
      phone: '9876543210',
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

async function uploadTestEvidence(cookie: string, latitude = 15.8617, longitude = 74.4578): Promise<string> {
  const boundary = '----WebKitFormBoundaryResidentTest';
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

test('1. GET /api/v1/reports/my/stats returns dynamic resident counters from real database', async () => {
  const { cookie: resident, userId } = await registerTestUser('resident.stats@belagavi.gov');

  // Initial stats: all 0
  const initialRes = await fetch(`${baseUrl}/api/v1/reports/my/stats`, {
    headers: { Cookie: `authToken=${resident}` },
  });
  assert.strictEqual(initialRes.status, 200);
  const initialJson = await initialRes.json();
  assert.strictEqual(initialJson.success, true);
  assert.strictEqual(initialJson.data.stats.totalSubmitted, 0);
  assert.strictEqual(initialJson.data.stats.pendingCount, 0);
  assert.strictEqual(initialJson.data.stats.inProgressCount, 0);
  assert.strictEqual(initialJson.data.stats.solvedCount, 0);
  assert.strictEqual(initialJson.data.stats.recentReports.length, 0);

  // Submit two complaints
  const ev1 = await uploadTestEvidence(resident, 15.8617, 74.4578);
  const rep1Res = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: `authToken=${resident}` },
    body: JSON.stringify({
      category: FaultCategory.OUTAGE,
      description: 'Streetlight outage outside home.',
      evidenceId: ev1,
    }),
  });
  assert.strictEqual(rep1Res.status, 201);
  const rep1 = (await rep1Res.json()).data.report;

  const ev2 = await uploadTestEvidence(resident, 15.8625, 74.4585);
  const rep2Res = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: `authToken=${resident}` },
    body: JSON.stringify({
      category: FaultCategory.FLICKERING,
      description: 'Dangerous flickering streetlight.',
      evidenceId: ev2,
    }),
  });
  assert.strictEqual(rep2Res.status, 201);
  const rep2 = (await rep2Res.json()).data.report;

  // Now stats should show total: 2, pending: 2
  const updatedRes = await fetch(`${baseUrl}/api/v1/reports/my/stats`, {
    headers: { Cookie: `authToken=${resident}` },
  });
  const updatedJson = await updatedRes.json();
  assert.strictEqual(updatedJson.data.stats.totalSubmitted, 2);
  assert.strictEqual(updatedJson.data.stats.pendingCount, 2);
  assert.strictEqual(updatedJson.data.stats.recentReports.length, 2);

  // Transition report 1 through valid states: SUBMITTED -> PENDING_VERIFICATION -> IN_PROGRESS
  const { cookie: admin } = await registerTestUser('admin.stats@belagavi.gov', 'ADMIN');
  await fetch(`${baseUrl}/api/v1/admin/reports/${rep1.id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: `authToken=${admin}` },
    body: JSON.stringify({ newStatus: ReportStatus.PENDING_VERIFICATION, remarks: 'Verified by admin' }),
  });
  await fetch(`${baseUrl}/api/v1/admin/reports/${rep1.id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: `authToken=${admin}` },
    body: JSON.stringify({ newStatus: ReportStatus.IN_PROGRESS, remarks: 'Crew dispatched' }),
  });

  // Resolve report 2 via admin: SUBMITTED -> PENDING_VERIFICATION -> RESOLVED
  await fetch(`${baseUrl}/api/v1/admin/reports/${rep2.id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: `authToken=${admin}` },
    body: JSON.stringify({ newStatus: ReportStatus.PENDING_VERIFICATION, remarks: 'Verified by admin' }),
  });
  await fetch(`${baseUrl}/api/v1/admin/reports/${rep2.id}/resolution`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: `authToken=${admin}` },
    body: JSON.stringify({ remarks: 'Replaced ballast and lamp' }),
  });

  // Verify updated counters: total: 2, pending: 0, inProgress: 1, solved: 1
  const finalRes = await fetch(`${baseUrl}/api/v1/reports/my/stats`, {
    headers: { Cookie: `authToken=${resident}` },
  });
  const finalJson = await finalRes.json();
  assert.strictEqual(finalJson.data.stats.totalSubmitted, 2);
  assert.strictEqual(finalJson.data.stats.pendingCount, 0);
  assert.strictEqual(finalJson.data.stats.inProgressCount, 1);
  assert.strictEqual(finalJson.data.stats.solvedCount, 1);
});

test('2. Submitting, updating, and resolving complaints triggers in-app notifications', async () => {
  const { cookie: resident, userId } = await registerTestUser('resident.notif@belagavi.gov');
  const { cookie: admin } = await registerTestUser('admin.notif@belagavi.gov', 'ADMIN');

  // Submit a report
  const ev = await uploadTestEvidence(resident);
  const repRes = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: `authToken=${resident}` },
    body: JSON.stringify({
      category: FaultCategory.POLE_DAMAGE,
      description: 'Streetlight pole tilted after rainstorm.',
      evidenceId: ev,
    }),
  });
  assert.strictEqual(repRes.status, 201);
  const rep = (await repRes.json()).data.report;

  // Check resident notifications: must have SUBMITTED notification
  const notif1Res = await fetch(`${baseUrl}/api/v1/notifications`, {
    headers: { Cookie: `authToken=${resident}` },
  });
  assert.strictEqual(notif1Res.status, 200);
  const notif1Json = await notif1Res.json();
  assert.strictEqual(notif1Json.success, true);
  assert.strictEqual(notif1Json.data.unreadCount, 1);
  assert.strictEqual(notif1Json.data.notifications.length, 1);
  assert.strictEqual(notif1Json.data.notifications[0].type, 'SUBMITTED');

  // Transition SUBMITTED -> PENDING_VERIFICATION -> IN_PROGRESS
  await fetch(`${baseUrl}/api/v1/admin/reports/${rep.id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: `authToken=${admin}` },
    body: JSON.stringify({ newStatus: ReportStatus.PENDING_VERIFICATION, remarks: 'Verified by admin' }),
  });

  // Admin marks IN_PROGRESS
  await fetch(`${baseUrl}/api/v1/admin/reports/${rep.id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: `authToken=${admin}` },
    body: JSON.stringify({ newStatus: ReportStatus.IN_PROGRESS, remarks: 'Pole repair team assigned' }),
  });

  // Admin marks RESOLVED
  await fetch(`${baseUrl}/api/v1/admin/reports/${rep.id}/resolution`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: `authToken=${admin}` },
    body: JSON.stringify({ remarks: 'Pole realigned and base reinforced' }),
  });

  // Check resident notifications: now 4 unread notifications (SUBMITTED, VERIFIED, IN_PROGRESS, RESOLVED)
  const notifAllRes = await fetch(`${baseUrl}/api/v1/notifications`, {
    headers: { Cookie: `authToken=${resident}` },
  });
  const notifAllJson = await notifAllRes.json();
  assert.strictEqual(notifAllJson.data.unreadCount, 4);
  assert.strictEqual(notifAllJson.data.notifications.length, 4);

  // Mark single notification read
  const firstNotifId = notifAllJson.data.notifications[0].id;
  const readRes = await fetch(`${baseUrl}/api/v1/notifications/${firstNotifId}/read`, {
    method: 'PATCH',
    headers: { Cookie: `authToken=${resident}` },
  });
  assert.strictEqual(readRes.status, 200);

  const checkReadRes = await fetch(`${baseUrl}/api/v1/notifications`, {
    headers: { Cookie: `authToken=${resident}` },
  });
  const checkReadJson = await checkReadRes.json();
  assert.strictEqual(checkReadJson.data.unreadCount, 3);

  // Mark all read
  const markAllRes = await fetch(`${baseUrl}/api/v1/notifications/read-all`, {
    method: 'POST',
    headers: { Cookie: `authToken=${resident}` },
  });
  assert.strictEqual(markAllRes.status, 200);

  const finalCheckRes = await fetch(`${baseUrl}/api/v1/notifications`, {
    headers: { Cookie: `authToken=${resident}` },
  });
  const finalCheckJson = await finalCheckRes.json();
  assert.strictEqual(finalCheckJson.data.unreadCount, 0);
});

test('3. Resident profile management updates details and enforces password security', async () => {
  const { cookie: resident } = await registerTestUser('resident.profile@belagavi.gov');

  // Update name and phone
  const updateRes = await fetch(`${baseUrl}/api/v1/auth/profile`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: `authToken=${resident}` },
    body: JSON.stringify({
      fullName: 'Ramesh Updated Patil',
      phone: '9123456789',
    }),
  });
  assert.strictEqual(updateRes.status, 200);
  const updateJson = await updateRes.json();
  assert.strictEqual(updateJson.data.user.fullName, 'Ramesh Updated Patil');
  assert.strictEqual(updateJson.data.user.phone, '9123456789');

  // Attempting to change password with WRONG current password must fail 401
  const badPwRes = await fetch(`${baseUrl}/api/v1/auth/profile`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: `authToken=${resident}` },
    body: JSON.stringify({
      currentPassword: 'WrongPassword123!',
      newPassword: 'BrandNewPassword123!',
    }),
  });
  assert.strictEqual(badPwRes.status, 401);

  // Changing password with CORRECT current password succeeds
  const goodPwRes = await fetch(`${baseUrl}/api/v1/auth/profile`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: `authToken=${resident}` },
    body: JSON.stringify({
      currentPassword: 'Password123!',
      newPassword: 'BrandNewPassword123!',
    }),
  });
  assert.strictEqual(goodPwRes.status, 200);

  // Verify login works with the new password
  const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'resident.profile@belagavi.gov',
      password: 'BrandNewPassword123!',
    }),
  });
  assert.strictEqual(loginRes.status, 200);
});

test('4. Notification isolation: residents cannot view another resident notifications', async () => {
  const { cookie: residentA } = await registerTestUser('resA@belagavi.gov');
  const { cookie: residentB } = await registerTestUser('resB@belagavi.gov');

  // Resident A uploads evidence and files a complaint
  const ev = await uploadTestEvidence(residentA);
  await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: `authToken=${residentA}` },
    body: JSON.stringify({
      category: FaultCategory.OUTAGE,
      description: 'Streetlight out in Peeranwadi.',
      evidenceId: ev,
    }),
  });

  // Resident A has 1 notification
  const notifARes = await fetch(`${baseUrl}/api/v1/notifications`, {
    headers: { Cookie: `authToken=${residentA}` },
  });
  const notifAJson = await notifARes.json();
  assert.strictEqual(notifAJson.data.unreadCount, 1);
  const notifAId = notifAJson.data.notifications[0].id;

  // Resident B has 0 notifications
  const notifBRes = await fetch(`${baseUrl}/api/v1/notifications`, {
    headers: { Cookie: `authToken=${residentB}` },
  });
  const notifBJson = await notifBRes.json();
  assert.strictEqual(notifBJson.data.unreadCount, 0);

  // Resident B cannot mark Resident A's notification as read (404/not found)
  const hackRes = await fetch(`${baseUrl}/api/v1/notifications/${notifAId}/read`, {
    method: 'PATCH',
    headers: { Cookie: `authToken=${residentB}` },
  });
  assert.strictEqual(hackRes.status, 404);
});
