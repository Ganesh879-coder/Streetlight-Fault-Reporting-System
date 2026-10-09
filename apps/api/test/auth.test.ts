import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert';
import http from 'http';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { pool } from '../src/database/pool.js';
import { config } from '../src/config/index.js';
import { hashPassword } from '../src/utils/security.js';
import { UserRole } from '@streetlight-care/shared';

let server: http.Server;
let baseUrl: string;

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
  // Clean users and sessions table between tests
  await pool.query('DELETE FROM sessions;');
  await pool.query('DELETE FROM users;');
});

// Helper to extract cookie from Set-Cookie header
function getAuthCookie(res: Response): string | null {
  const cookieHeader = res.headers.get('set-cookie');
  if (!cookieHeader) return null;
  const match = cookieHeader.match(/authToken=([^;]+)/);
  return match ? match[1] : null;
}

test('1. Valid resident registration succeeds and sets HTTP-only cookie', async () => {
  const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Sunil Patil',
      email: 'sunil.patil@example.com',
      password: 'SecurePassword123!',
      phone: '9876543210',
    }),
  });

  assert.strictEqual(res.status, 201);
  const json = await res.json();
  assert.strictEqual(json.success, true);
  assert.strictEqual(json.data.user.email, 'sunil.patil@example.com');
  assert.strictEqual(json.data.user.role, UserRole.RESIDENT);

  // Cookie must be set
  const cookie = getAuthCookie(res);
  assert.ok(cookie, 'authToken cookie should be present in response');
});

test('2. Invalid email and password inputs are rejected by Zod validation', async () => {
  // Test invalid email
  const resBadEmail = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Sunil Patil',
      email: 'not-an-email',
      password: 'ValidPassword123!',
    }),
  });
  assert.strictEqual(resBadEmail.status, 400);
  const jsonBadEmail = await resBadEmail.json();
  assert.strictEqual(jsonBadEmail.success, false);
  assert.strictEqual(jsonBadEmail.error.code, 'VALIDATION_ERROR');

  // Test short password
  const resBadPassword = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Sunil Patil',
      email: 'valid@example.com',
      password: 'short', // less than 8 characters
    }),
  });
  assert.strictEqual(resBadPassword.status, 400);
  const jsonBadPassword = await resBadPassword.json();
  assert.strictEqual(jsonBadPassword.success, false);
  assert.strictEqual(jsonBadPassword.error.code, 'VALIDATION_ERROR');
});

test('3. Duplicate email registration is rejected with 409 Conflict', async () => {
  // Register first user
  await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Pooja K',
      email: 'pooja@macche.org',
      password: 'Password123!',
    }),
  });

  // Attempt duplicate registration
  const duplicateRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Pooja Duplicate',
      email: 'pooja@macche.org',
      password: 'AnotherPassword456!',
    }),
  });

  assert.strictEqual(duplicateRes.status, 409);
  const json = await duplicateRes.json();
  assert.strictEqual(json.success, false);
  assert.strictEqual(json.error.code, 'DUPLICATE_EMAIL');
});

test('4. Successful login returns user profile and sets session cookie', async () => {
  // Register resident
  await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Ramesh Naik',
      email: 'ramesh@macche.org',
      password: 'MyPassword123!',
    }),
  });

  // Perform login
  const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'ramesh@macche.org',
      password: 'MyPassword123!',
    }),
  });

  assert.strictEqual(loginRes.status, 200);
  const json = await loginRes.json();
  assert.strictEqual(json.success, true);
  assert.strictEqual(json.data.user.fullName, 'Ramesh Naik');
  assert.strictEqual(json.data.user.role, UserRole.RESIDENT);

  const cookie = getAuthCookie(loginRes);
  assert.ok(cookie);
});

test('5. Incorrect login credentials return 401 Unauthorized', async () => {
  // Register resident
  await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Geeta B',
      email: 'geeta@macche.org',
      password: 'CorrectPassword123!',
    }),
  });

  // Attempt login with wrong password
  const badLoginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'geeta@macche.org',
      password: 'WrongPassword999!',
    }),
  });

  assert.strictEqual(badLoginRes.status, 401);
  const json = await badLoginRes.json();
  assert.strictEqual(json.success, false);
  assert.strictEqual(json.error.code, 'INVALID_CREDENTIALS');
});

test('6. Logout revokes server-side session and clears cookie', async () => {
  // Register and login
  const regRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Anil K',
      email: 'anil@macche.org',
      password: 'Password123!',
    }),
  });
  const cookie = getAuthCookie(regRes)!;

  // Verify /me works before logout
  const meBefore = await fetch(`${baseUrl}/api/v1/auth/me`, {
    headers: { Cookie: `authToken=${cookie}` },
  });
  assert.strictEqual(meBefore.status, 200);

  // Logout
  const logoutRes = await fetch(`${baseUrl}/api/v1/auth/logout`, {
    method: 'POST',
    headers: { Cookie: `authToken=${cookie}` },
  });
  assert.strictEqual(logoutRes.status, 200);

  // Verify /me now fails with 401 (session revoked in DB)
  const meAfter = await fetch(`${baseUrl}/api/v1/auth/me`, {
    headers: { Cookie: `authToken=${cookie}` },
  });
  assert.strictEqual(meAfter.status, 401);
  const meJson = await meAfter.json();
  assert.strictEqual(meJson.error.code, 'SESSION_REVOKED_OR_EXPIRED');
});

test('7. Session restoration succeeds via GET /api/v1/auth/me', async () => {
  const regRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Deepa Hegde',
      email: 'deepa@macche.org',
      password: 'Password123!',
      phone: '9880012345',
    }),
  });
  const cookie = getAuthCookie(regRes)!;

  // Call /me with session cookie
  const meRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
    headers: { Cookie: `authToken=${cookie}` },
  });
  assert.strictEqual(meRes.status, 200);
  const json = await meRes.json();
  assert.strictEqual(json.success, true);
  assert.strictEqual(json.data.user.email, 'deepa@macche.org');
  assert.strictEqual(json.data.user.fullName, 'Deepa Hegde');
  assert.strictEqual(json.data.user.phone, '9880012345');
});

test('8. Expired-token rejection returns 401 TOKEN_EXPIRED', async () => {
  // Sign an expired JWT token
  const expiredToken = jwt.sign(
    { userId: '11111111-1111-1111-1111-111111111111', sessionId: '22222222-2222-2222-2222-222222222222', role: UserRole.RESIDENT },
    config.jwt.secret,
    { expiresIn: '-1s' }
  );

  const res = await fetch(`${baseUrl}/api/v1/auth/me`, {
    headers: { Cookie: `authToken=${expiredToken}` },
  });

  assert.strictEqual(res.status, 401);
  const json = await res.json();
  assert.strictEqual(json.error.code, 'TOKEN_EXPIRED');
});

test('9. Attempted resident-to-admin privilege escalation is neutralized', async () => {
  // Malicious user sends "role": "ADMIN" in registration body
  const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Attacker Malicious',
      email: 'attacker@bad.org',
      password: 'HackerPassword123!',
      role: 'ADMIN', // Escalation attempt
    }),
  });

  assert.strictEqual(res.status, 201);
  const json = await res.json();
  // Server MUST override or enforce RESIDENT
  assert.strictEqual(json.data.user.role, UserRole.RESIDENT);

  // Verify in PostgreSQL database directly
  const dbCheck = await pool.query('SELECT role FROM users WHERE email = $1', ['attacker@bad.org']);
  assert.strictEqual(dbCheck.rows[0].role, UserRole.RESIDENT);
});

test('10. Resident blocked from admin APIs with 403 Forbidden', async () => {
  // Register regular resident
  const regRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Regular Citizen',
      email: 'citizen@macche.org',
      password: 'CitizenPassword123!',
    }),
  });
  const residentCookie = getAuthCookie(regRes)!;

  // Attempt to access admin ping endpoint
  const adminRes = await fetch(`${baseUrl}/api/v1/admin/ping`, {
    headers: { Cookie: `authToken=${residentCookie}` },
  });

  assert.strictEqual(adminRes.status, 403);
  const json = await adminRes.json();
  assert.strictEqual(json.success, false);
  assert.strictEqual(json.error.code, 'FORBIDDEN');
});

test('11. Administrator allowed to use authorized admin APIs', async () => {
  // Provision administrator directly into database
  const passwordHash = await hashPassword('AdminPass2026!');
  const adminUser = await pool.query(
    `INSERT INTO users (email, password_hash, full_name, role, is_active)
     VALUES ('chief.admin@macche.gov', $1, 'Chief Admin', 'ADMIN', TRUE)
     RETURNING id`,
    [passwordHash]
  );
  const adminId = adminUser.rows[0].id;

  // Login as admin
  const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'chief.admin@macche.gov',
      password: 'AdminPass2026!',
    }),
  });

  assert.strictEqual(loginRes.status, 200);
  const adminCookie = getAuthCookie(loginRes)!;

  // Access admin endpoint
  const adminRes = await fetch(`${baseUrl}/api/v1/admin/ping`, {
    headers: { Cookie: `authToken=${adminCookie}` },
  });

  assert.strictEqual(adminRes.status, 200);
  const json = await adminRes.json();
  assert.strictEqual(json.success, true);
  assert.strictEqual(json.data.role, UserRole.ADMIN);
  assert.strictEqual(json.data.adminId, adminId);
});

test('12. Passwords and hashes are never returned in API responses', async () => {
  // Register
  const regRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Secret Tester',
      email: 'secret@macche.org',
      password: 'SuperSecretPass123!',
    }),
  });
  const regJson = await regRes.json();
  assert.strictEqual(regJson.data.user.password, undefined);
  assert.strictEqual(regJson.data.user.password_hash, undefined);
  assert.strictEqual(regJson.data.user.passwordHash, undefined);

  // Login
  const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'secret@macche.org',
      password: 'SuperSecretPass123!',
    }),
  });
  const loginJson = await loginRes.json();
  assert.strictEqual(loginJson.data.user.password, undefined);
  assert.strictEqual(loginJson.data.user.password_hash, undefined);
  assert.strictEqual(loginJson.data.user.passwordHash, undefined);

  // Me
  const cookie = getAuthCookie(loginRes)!;
  const meRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
    headers: { Cookie: `authToken=${cookie}` },
  });
  const meJson = await meRes.json();
  assert.strictEqual(meJson.data.user.password, undefined);
  assert.strictEqual(meJson.data.user.password_hash, undefined);
  assert.strictEqual(meJson.data.user.passwordHash, undefined);
});

test('13. Unauthenticated requests to protected endpoints return 401', async () => {
  const meRes = await fetch(`${baseUrl}/api/v1/auth/me`);
  assert.strictEqual(meRes.status, 401);
  const meJson = await meRes.json();
  assert.strictEqual(meJson.error.code, 'UNAUTHENTICATED');

  const adminRes = await fetch(`${baseUrl}/api/v1/admin/ping`);
  assert.strictEqual(adminRes.status, 401);
  const adminJson = await adminRes.json();
  assert.strictEqual(adminJson.error.code, 'UNAUTHENTICATED');
});

test('14. Cross-site origin protection blocks malicious browser origins', async () => {
  // Test POST with malicious Origin header
  const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Origin': 'https://malicious-phishing-site.com',
    },
    body: JSON.stringify({
      fullName: 'Phishing Victim',
      email: 'victim@macche.org',
      password: 'Password123!',
    }),
  });

  assert.strictEqual(res.status, 403);
  const json = await res.json();
  assert.strictEqual(json.success, false);
  assert.strictEqual(json.error.code, 'CSRF_BLOCKED');
});
