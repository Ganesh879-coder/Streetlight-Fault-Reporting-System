import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createApp } from '../src/app.js';
import { pool } from '../src/database/pool.js';
import { config } from '../src/config/index.js';
import { UserRole } from '@streetlight-care/shared';

let server: http.Server;
let baseUrl: string;

// Sample Valid Image Buffers for automated testing
const VALID_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

const VALID_WEBP_BUFFER = Buffer.from(
  'UklGRjIAAABXRUJQVlA4ICYAAACyAgCdASoBAAEALmk0mk0iIiIiIgBoSygABc6WWgAA/vehgAAA',
  'base64'
);

const FAKE_JPG_BUFFER = Buffer.from('Plain text file masquerading with a .jpg filename');
const MALFORMED_PNG_BUFFER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02, 0x03]);
const GIF_BUFFER = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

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

async function registerTestUser(email: string, role = 'RESIDENT'): Promise<string> {
  const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Test Resident',
      email,
      password: 'Password123!',
    }),
  });
  const cookie = getAuthCookie(res);
  assert.ok(cookie);

  if (role === 'ADMIN') {
    await pool.query('UPDATE users SET role = $1 WHERE email = $2', [UserRole.ADMIN, email]);
  }

  return cookie;
}

// Multipart helper for Native fetch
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

test('1. Unauthenticated users cannot upload evidence', async () => {
  const { body, contentType } = buildMultipartPayload(
    { latitude: '15.8617', longitude: '74.4578' },
    { fieldName: 'image', filename: 'street.png', buffer: VALID_PNG_BUFFER, contentType: 'image/png' }
  );

  const res = await fetch(`${baseUrl}/api/v1/evidence`, {
    method: 'POST',
    headers: { 'Content-Type': contentType },
    body,
  });

  assert.strictEqual(res.status, 401);
  const json = await res.json();
  assert.strictEqual(json.error.code, 'UNAUTHENTICATED');
});

test('2. An authenticated resident can upload a valid image', async () => {
  const cookie = await registerTestUser('resident.uploader@macche.org');

  const { body, contentType } = buildMultipartPayload(
    {
      latitude: '15.8617',
      longitude: '74.4578',
      gpsAccuracyMeters: '4.5',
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
  assert.strictEqual(json.success, true);
  assert.ok(json.data.evidence.id);
  assert.strictEqual(json.data.evidence.mimeType, 'image/png');
  assert.strictEqual(json.data.evidence.status, 'STAGED');
  assert.strictEqual(json.data.evidence.isOutsideStudyArea, false);
});

test('3. Malformed image bytes are rejected', async () => {
  const cookie = await registerTestUser('malformed@macche.org');

  const { body, contentType } = buildMultipartPayload(
    { latitude: '15.8617', longitude: '74.4578' },
    { fieldName: 'image', filename: 'corrupted.png', buffer: MALFORMED_PNG_BUFFER, contentType: 'image/png' }
  );

  const res = await fetch(`${baseUrl}/api/v1/evidence`, {
    method: 'POST',
    headers: {
      'Content-Type': contentType,
      Cookie: `authToken=${cookie}`,
    },
    body,
  });

  assert.strictEqual(res.status, 400);
  const json = await res.json();
  assert.strictEqual(json.success, false);
  assert.strictEqual(json.error.code, 'INVALID_IMAGE');
});

test('4. A fake .jpg file containing text is rejected by magic number check', async () => {
  const cookie = await registerTestUser('fake.jpg@macche.org');

  const { body, contentType } = buildMultipartPayload(
    { latitude: '15.8617', longitude: '74.4578' },
    { fieldName: 'image', filename: 'malicious.jpg', buffer: FAKE_JPG_BUFFER, contentType: 'image/jpeg' }
  );

  const res = await fetch(`${baseUrl}/api/v1/evidence`, {
    method: 'POST',
    headers: {
      'Content-Type': contentType,
      Cookie: `authToken=${cookie}`,
    },
    body,
  });

  assert.strictEqual(res.status, 400);
  const json = await res.json();
  assert.strictEqual(json.error.code, 'INVALID_IMAGE');
});

test('5. Oversized files are rejected', async () => {
  const cookie = await registerTestUser('oversized@macche.org');
  // Buffer exceeding 10MB
  const bigBuffer = Buffer.alloc(11 * 1024 * 1024, 0x41);

  const { body, contentType } = buildMultipartPayload(
    { latitude: '15.8617', longitude: '74.4578' },
    { fieldName: 'image', filename: 'huge.jpg', buffer: bigBuffer, contentType: 'image/jpeg' }
  );

  const res = await fetch(`${baseUrl}/api/v1/evidence`, {
    method: 'POST',
    headers: {
      'Content-Type': contentType,
      Cookie: `authToken=${cookie}`,
    },
    body,
  });

  assert.strictEqual(res.status, 400);
  const json = await res.json();
  assert.ok(json.error.code === 'FILE_TOO_LARGE' || json.error.code === 'INVALID_IMAGE');
});

test('6. Unsupported image formats like GIF are rejected', async () => {
  const cookie = await registerTestUser('gif@macche.org');

  const { body, contentType } = buildMultipartPayload(
    { latitude: '15.8617', longitude: '74.4578' },
    { fieldName: 'image', filename: 'animation.gif', buffer: GIF_BUFFER, contentType: 'image/gif' }
  );

  const res = await fetch(`${baseUrl}/api/v1/evidence`, {
    method: 'POST',
    headers: {
      'Content-Type': contentType,
      Cookie: `authToken=${cookie}`,
    },
    body,
  });

  assert.strictEqual(res.status, 400);
  const json = await res.json();
  assert.strictEqual(json.error.code, 'INVALID_IMAGE');
});

test('7. Server-generated storage names are used (not client filename)', async () => {
  const cookie = await registerTestUser('storage.name@macche.org');

  const { body, contentType } = buildMultipartPayload(
    { latitude: '15.8617', longitude: '74.4578' },
    { fieldName: 'image', filename: '../../../etc/passwd.png', buffer: VALID_PNG_BUFFER, contentType: 'image/png' }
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
  const evidenceId = json.data.evidence.id;

  // Query DB directly to inspect actual storage path
  const dbRes = await pool.query('SELECT storage_path FROM evidence_uploads WHERE id = $1', [evidenceId]);
  const storedName = dbRes.rows[0].storage_path;

  // Stored name must be a random UUID with extension, never the client filename
  assert.notStrictEqual(storedName, '../../../etc/passwd.png');
  assert.match(storedName, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$/);

  // File must exist in private storage directory
  const filePath = path.join(config.storage.dir, storedName);
  assert.strictEqual(fs.existsSync(filePath), true);
});

test('8. SHA-256 is accurately calculated from received bytes', async () => {
  const cookie = await registerTestUser('hash.check@macche.org');
  const expectedHash = crypto.createHash('sha256').update(VALID_WEBP_BUFFER).digest('hex');

  const { body, contentType } = buildMultipartPayload(
    { latitude: '15.8617', longitude: '74.4578' },
    { fieldName: 'image', filename: 'photo.webp', buffer: VALID_WEBP_BUFFER, contentType: 'image/webp' }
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
  assert.strictEqual(json.data.evidence.sha256Hash, expectedHash);
});

test('9. Evidence ownership is enforced and owner can retrieve metadata and image', async () => {
  const cookie = await registerTestUser('owner@macche.org');

  const { body, contentType } = buildMultipartPayload(
    { latitude: '15.8617', longitude: '74.4578' },
    { fieldName: 'image', filename: 'evidence.png', buffer: VALID_PNG_BUFFER, contentType: 'image/png' }
  );

  const uploadRes = await fetch(`${baseUrl}/api/v1/evidence`, {
    method: 'POST',
    headers: { 'Content-Type': contentType, Cookie: `authToken=${cookie}` },
    body,
  });
  const uploadJson = await uploadRes.json();
  const evidenceId = uploadJson.data.evidence.id;

  // Metadata retrieval
  const metaRes = await fetch(`${baseUrl}/api/v1/evidence/${evidenceId}`, {
    headers: { Cookie: `authToken=${cookie}` },
  });
  assert.strictEqual(metaRes.status, 200);

  // Image retrieval
  const imgRes = await fetch(`${baseUrl}/api/v1/evidence/${evidenceId}/image`, {
    headers: { Cookie: `authToken=${cookie}` },
  });
  assert.strictEqual(imgRes.status, 200);
  assert.strictEqual(imgRes.headers.get('content-type'), 'image/png');
  const imgBytes = await imgRes.arrayBuffer();
  assert.strictEqual(imgBytes.byteLength, VALID_PNG_BUFFER.length);
});

test('10. Other residents cannot retrieve private evidence (403 Forbidden)', async () => {
  const ownerCookie = await registerTestUser('owner.resident@macche.org');
  const intruderCookie = await registerTestUser('intruder.resident@macche.org');

  const { body, contentType } = buildMultipartPayload(
    { latitude: '15.8617', longitude: '74.4578' },
    { fieldName: 'image', filename: 'private.png', buffer: VALID_PNG_BUFFER, contentType: 'image/png' }
  );

  const uploadRes = await fetch(`${baseUrl}/api/v1/evidence`, {
    method: 'POST',
    headers: { 'Content-Type': contentType, Cookie: `authToken=${ownerCookie}` },
    body,
  });
  const evidenceId = (await uploadRes.json()).data.evidence.id;

  // Intruder tries to get metadata
  const metaRes = await fetch(`${baseUrl}/api/v1/evidence/${evidenceId}`, {
    headers: { Cookie: `authToken=${intruderCookie}` },
  });
  assert.strictEqual(metaRes.status, 403);

  // Intruder tries to get image
  const imgRes = await fetch(`${baseUrl}/api/v1/evidence/${evidenceId}/image`, {
    headers: { Cookie: `authToken=${intruderCookie}` },
  });
  assert.strictEqual(imgRes.status, 403);
});

test('11. Unauthorized requests to image retrieval return 401', async () => {
  const fakeId = '11111111-1111-1111-1111-111111111111';
  const res = await fetch(`${baseUrl}/api/v1/evidence/${fakeId}/image`);
  assert.strictEqual(res.status, 401);
});

test('12. Client-supplied ownership fields cannot override authenticated user', async () => {
  const residentCookie = await registerTestUser('honest.user@macche.org');
  const victimId = '00000000-0000-0000-0000-000000000000';

  const { body, contentType } = buildMultipartPayload(
    {
      latitude: '15.8617',
      longitude: '74.4578',
      userId: victimId, // Malicious override attempt
    },
    { fieldName: 'image', filename: 'photo.png', buffer: VALID_PNG_BUFFER, contentType: 'image/png' }
  );

  const res = await fetch(`${baseUrl}/api/v1/evidence`, {
    method: 'POST',
    headers: { 'Content-Type': contentType, Cookie: `authToken=${residentCookie}` },
    body,
  });

  assert.strictEqual(res.status, 201);
  const json = await res.json();

  // Must belong to honest user, not victimId
  assert.notStrictEqual(json.data.evidence.userId, victimId);

  // Fetch honest user's real ID
  const meRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
    headers: { Cookie: `authToken=${residentCookie}` },
  });
  const meJson = await meRes.json();
  assert.strictEqual(json.data.evidence.userId, meJson.data.user.id);
});

test('13. Invalid coordinates and accuracy values are rejected', async () => {
  const cookie = await registerTestUser('coords.test@macche.org');

  // Latitude > 90
  const { body, contentType } = buildMultipartPayload(
    { latitude: '95.5', longitude: '74.4578' },
    { fieldName: 'image', filename: 'photo.png', buffer: VALID_PNG_BUFFER, contentType: 'image/png' }
  );

  const res = await fetch(`${baseUrl}/api/v1/evidence`, {
    method: 'POST',
    headers: { 'Content-Type': contentType, Cookie: `authToken=${cookie}` },
    body,
  });

  assert.strictEqual(res.status, 400);
  const json = await res.json();
  assert.strictEqual(json.error.code, 'VALIDATION_ERROR');
});

test('14. Geofence evaluation flags locations outside Macche study area with a warning', async () => {
  const cookie = await registerTestUser('geofence.test@macche.org');

  // Coordinates far away (e.g. New Delhi: 28.6139, 77.2090)
  const { body, contentType } = buildMultipartPayload(
    { latitude: '28.6139', longitude: '77.2090' },
    { fieldName: 'image', filename: 'delhi.png', buffer: VALID_PNG_BUFFER, contentType: 'image/png' }
  );

  const res = await fetch(`${baseUrl}/api/v1/evidence`, {
    method: 'POST',
    headers: { 'Content-Type': contentType, Cookie: `authToken=${cookie}` },
    body,
  });

  assert.strictEqual(res.status, 201);
  const json = await res.json();
  assert.strictEqual(json.data.evidence.isOutsideStudyArea, true);
  assert.ok(json.data.evidence.distanceFromCenterKm > 100);
});

test('15. Administrator can access any evidence image for verification', async () => {
  const residentCookie = await registerTestUser('resident.creator@macche.org');
  const adminCookie = await registerTestUser('admin.reviewer@macche.gov', 'ADMIN');

  const { body, contentType } = buildMultipartPayload(
    { latitude: '15.8617', longitude: '74.4578' },
    { fieldName: 'image', filename: 'streetlight.png', buffer: VALID_PNG_BUFFER, contentType: 'image/png' }
  );

  const uploadRes = await fetch(`${baseUrl}/api/v1/evidence`, {
    method: 'POST',
    headers: { 'Content-Type': contentType, Cookie: `authToken=${residentCookie}` },
    body,
  });
  const evidenceId = (await uploadRes.json()).data.evidence.id;

  // Admin retrieves resident's evidence
  const adminGetRes = await fetch(`${baseUrl}/api/v1/evidence/${evidenceId}`, {
    headers: { Cookie: `authToken=${adminCookie}` },
  });
  assert.strictEqual(adminGetRes.status, 200);

  const adminImgRes = await fetch(`${baseUrl}/api/v1/evidence/${evidenceId}/image`, {
    headers: { Cookie: `authToken=${adminCookie}` },
  });
  assert.strictEqual(adminImgRes.status, 200);
});

test('16. Missing image payload is rejected with clear error', async () => {
  const cookie = await registerTestUser('no.file@macche.org');

  const { body, contentType } = buildMultipartPayload({
    latitude: '15.8617',
    longitude: '74.4578',
  });

  const res = await fetch(`${baseUrl}/api/v1/evidence`, {
    method: 'POST',
    headers: { 'Content-Type': contentType, Cookie: `authToken=${cookie}` },
    body,
  });

  assert.strictEqual(res.status, 400);
  const json = await res.json();
  assert.strictEqual(json.error.code, 'MISSING_FILE');
});

test('17. Existing health endpoint remains healthy with database active', async () => {
  const res = await fetch(`${baseUrl}/api/v1/health`);
  assert.strictEqual(res.status, 200);
  const json = await res.json();
  assert.strictEqual(json.success, true);
  assert.strictEqual(json.data.status, 'healthy');
  assert.strictEqual(json.data.services.database.status, 'connected');
});
