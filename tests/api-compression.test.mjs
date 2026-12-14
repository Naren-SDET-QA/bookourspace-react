import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer, get } from 'node:http';
import { once } from 'node:events';
import { gzipSync, gunzipSync } from 'node:zlib';
import { apiCompression } from '../src/server/apiCompression.ts';

test('API gzip compression handles large JSON, skips small responses and preserves cache headers', async () => {
  const app = express();
  app.use(apiCompression);
  app.get('/api/large', (_req, res) => { res.setHeader('Cache-Control', 'no-store'); res.json({ rows: Array.from({ length: 200 }, (_, i) => ({ id: i, text: 'x'.repeat(40) })) }); });
  app.get('/api/small', (_req, res) => res.json({ ok: true }));
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    const raw = await fetch(`${origin}/api/large`, { headers: { 'Accept-Encoding': 'identity' } });
    const rawBody = await raw.text();
    assert.equal(raw.headers.get('content-encoding'), null);
    assert.match(raw.headers.get('cache-control') || '', /no-store/);
    assert.ok(rawBody.length > 1024);

    // Fetch with gzip and decode manually via Node's http stack (undici auto-decodes).
    const compressed = await new Promise((resolve, reject) => {
      const req = get({ host: '127.0.0.1', port: server.address().port, path: '/api/large', headers: { 'Accept-Encoding': 'gzip' } }, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve({ headers: res.headers, body: Buffer.concat(chunks) }));
      });
      req.on('error', reject);
    });
    assert.equal(compressed.headers['content-encoding'], 'gzip');
    assert.equal(compressed.headers['cache-control'], 'no-store');
    const decoded = JSON.parse(gunzipSync(compressed.body).toString('utf8'));
    assert.equal(decoded.rows.length, 200);
    assert.ok(compressed.body.length < rawBody.length / 2);
    assert.equal(gzipSync(Buffer.from(rawBody), { level: 4 }).length, compressed.body.length);

    const small = await fetch(`${origin}/api/small`, { headers: { 'Accept-Encoding': 'gzip' } });
    assert.equal(small.headers.get('content-encoding'), null);
    assert.deepEqual(await small.json(), { ok: true });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
