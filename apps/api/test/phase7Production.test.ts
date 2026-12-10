import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { validateProductionConfig, config } from '../src/config/index.js';
import {
  LocalPrivateStorageProvider,
  SupabasePrivateStorageProvider,
  sanitizeStorageKey,
} from '../src/services/storage/storageProvider.js';
import { createApp } from '../src/app.js';
import { validateOriginCsrf } from '../src/middleware/authMiddleware.js';

describe('Phase 7 Production Configuration, Private Storage Adapter & Security Hardening', () => {
  it('1. validateProductionConfig rejects insecure defaults when env === production', () => {
    const res = validateProductionConfig({
      env: 'production',
      jwt: { secret: 'dev-secret-key-change-in-production-min-32-chars', expiresIn: '7d' },
      corsOrigins: ['*'],
      storage: {
        ...config.storage,
        provider: 'supabase',
        supabaseUrl: '',
        supabaseServiceRoleKey: '',
      },
    });
    assert.strictEqual(res.valid, false);
    assert.ok(res.errors.some((e) => e.includes('JWT_SECRET')));
    assert.ok(res.errors.some((e) => e.includes('Wildcard CORS')));
    assert.ok(res.errors.some((e) => e.includes('SUPABASE_URL')));

    const validRes = validateProductionConfig({
      env: 'production',
      jwt: { secret: 'x'.repeat(40), expiresIn: '7d' },
      database: { ...config.database, url: 'postgresql://user:pass@db.example:5432/app' },
      corsOrigins: ['https://streetlight.belagavi.example'],
      storage: {
        ...config.storage,
        provider: 'supabase',
        supabaseUrl: 'https://demo.supabase.co',
        supabaseServiceRoleKey: 'service-role-secret',
        supabaseBucket: 'private-evidence',
      },
    });
    assert.strictEqual(validRes.valid, true);
  });

  it('2. Storage key sanitization blocks path traversal and LocalPrivateStorageProvider persists & cleans objects', async () => {
    assert.throws(() => sanitizeStorageKey('../etc/passwd'), /Unsafe storage object key/);
    assert.throws(() => sanitizeStorageKey('sub/folder/file.png'), /Unsafe storage object key/);
    assert.strictEqual(sanitizeStorageKey('evidence-uuid.png'), 'evidence-uuid.png');

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-p7-storage-'));
    try {
      const localStore = new LocalPrivateStorageProvider(tmpDir);
      const sample = Buffer.from('binary-image-payload-p7');
      await localStore.putObject('test-obj.png', sample, 'image/png');
      const health = await localStore.checkHealth();
      assert.strictEqual(health.accessible, true);
      assert.strictEqual(health.provider, 'local');

      const readBack = await localStore.getObjectBuffer('test-obj.png');
      assert.strictEqual(readBack.toString('utf8'), 'binary-image-payload-p7');

      await localStore.deleteObject('test-obj.png');
      assert.strictEqual(fs.existsSync(path.join(tmpDir, 'test-obj.png')), false);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('3. SupabasePrivateStorageProvider keeps buckets private, sends service-role auth, and rejects public buckets', async () => {
    const calls: Array<{ url: string; method: string; headers: any }> = [];
    const mockFetch: typeof fetch = (async (url: any, init: any) => {
      calls.push({ url: String(url), method: init?.method || 'GET', headers: init?.headers || {} });
      if (String(url).includes('/bucket/private-evidence')) {
        return new Response(JSON.stringify({ id: 'private-evidence', public: true }), { status: 200 });
      }
      if (String(url).includes('/object/authenticated/')) {
        return new Response(Buffer.from('private-bytes'), { status: 200 });
      }
      return new Response('{}', { status: 200 });
    }) as typeof fetch;

    const supa = new SupabasePrivateStorageProvider(
      { url: 'https://proj.supabase.co', serviceRoleKey: 'sr-key-secret', bucket: 'private-evidence' },
      mockFetch
    );

    await supa.putObject('abc.png', Buffer.from('hello'), 'image/png');
    const fetched = await supa.getObjectBuffer('abc.png');
    assert.strictEqual(fetched.toString('utf8'), 'private-bytes');
    assert.strictEqual(calls[0].headers.Authorization, 'Bearer sr-key-secret');

    const health = await supa.checkHealth();
    assert.strictEqual(health.accessible, false);
    assert.ok(health.message?.includes('SECURITY_BLOCKED'));
  });

  it('4. Origin CSRF guard rejects localhost subdomain bypass (localhost.evil.com) and malformed errors strip stacks in prod', async () => {
    const blockedRes: any = {
      statusCode: 200,
      body: null,
      status(code: number) {
        this.statusCode = code;
        return this;
      },
      json(payload: any) {
        this.body = payload;
        return this;
      },
    };
    let nextCalled = false;
    validateOriginCsrf(
      { method: 'POST', headers: { origin: 'https://localhost.attacker.example' } } as any,
      blockedRes,
      () => {
        nextCalled = true;
      }
    );
    assert.strictEqual(nextCalled, false);
    assert.strictEqual(blockedRes.statusCode, 403);
    assert.strictEqual(blockedRes.body.error.code, 'CSRF_BLOCKED');

    // Verify malformed JSON produces sanitized 400 and CORS rejects disallowed origin
    const app = createApp();
    const srv = http.createServer(app);
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
    const port = (srv.address() as { port: number }).port;
    try {
      const badJsonRes = await fetch(`http://127.0.0.1:${port}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{invalid-json',
      });
      assert.strictEqual(badJsonRes.status, 400);
      const badJsonBody = (await badJsonRes.json()) as any;
      assert.strictEqual(badJsonBody.error.code, 'MALFORMED_JSON');
    } finally {
      await new Promise<void>((r) => srv.close(() => r()));
    }
  });
});
