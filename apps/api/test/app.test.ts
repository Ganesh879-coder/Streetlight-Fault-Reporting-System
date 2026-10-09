import test from 'node:test';
import assert from 'node:assert';
import http from 'http';
import { createApp } from '../src/app.js';

test('GET / returns API welcome info', async () => {
  const app = createApp();
  const server = http.createServer(app);

  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as { port: number };

  try {
    const res = await fetch(`http://localhost:${address.port}/`);
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.name, 'Streetlight Care API');
    assert.strictEqual(body.community, 'Macche, Belagavi');
  } finally {
    server.close();
  }
});

test('GET /api/v1/health returns health check response', async () => {
  const app = createApp();
  const server = http.createServer(app);

  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as { port: number };

  try {
    const res = await fetch(`http://localhost:${address.port}/api/v1/health`);
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.success, true);
    assert.strictEqual(typeof body.data.uptimeSeconds, 'number');
    assert.strictEqual(typeof body.data.services.aiEngine.provider, 'string');
  } finally {
    server.close();
  }
});

test('GET /api/v1/non-existent-route returns 404 error envelope', async () => {
  const app = createApp();
  const server = http.createServer(app);

  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as { port: number };

  try {
    const res = await fetch(`http://localhost:${address.port}/api/v1/non-existent-route`);
    assert.strictEqual(res.status, 404);
    const body = await res.json();
    assert.strictEqual(body.success, false);
    assert.strictEqual(body.error.code, 'NOT_FOUND');
  } finally {
    server.close();
  }
});
