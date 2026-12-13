import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createDistributedApiRateLimitMiddleware } from '../src/server/distributedApiRateLimit.ts';

async function withServer(middleware, run) {
  const app = express();
  app.use(middleware);
  app.post('/api/bookings/:id', (_req, res) => res.json({ ok: true }));
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try { await run(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise((resolve) => server.close(resolve)); }
}

test('distributed limiter sends normalized route, method and HMAC bucket to PostgreSQL', async () => {
  const calls = [];
  const pool = { async query(_sql, params) { calls.push(params); return { rows: [{ allowed: true, retry_after_seconds: 60, remaining: 29 }] }; } };
  await withServer(createDistributedApiRateLimitMiddleware({ pool, hmacSecret: 'a'.repeat(32), enabled: true }), async (origin) => {
    const response = await fetch(`${origin}/api/bookings/123456`, { method: 'POST' });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('ratelimit-remaining'), '29');
  });
  assert.equal(calls.length, 1);
  assert.match(calls[0][0], /^[a-f0-9]{64}$/);
  assert.equal(calls[0][1], 120);
  assert.equal(calls[0][2], 60);
  assert.equal(JSON.stringify(calls).includes('127.0.0.1'), false);
});

test('distributed limiter returns 429 and Retry-After when PostgreSQL denies a request', async () => {
  const pool = { async query() { return { rows: [{ allowed: false, retry_after_seconds: 7, remaining: 0 }] }; } };
  await withServer(createDistributedApiRateLimitMiddleware({ pool, hmacSecret: 'b'.repeat(32), enabled: true }), async (origin) => {
    const response = await fetch(`${origin}/api/bookings/123456`, { method: 'POST' });
    assert.equal(response.status, 429);
    assert.equal(response.headers.get('retry-after'), '7');
    assert.deepEqual(await response.json(), { ok: false, error: 'RATE_LIMITED', retryAfterSeconds: 7 });
  });
});

test('enabled limiter fails closed on database failure and does not log database errors', async () => {
  const pool = { async query() { throw new Error('private connection details'); } };
  await withServer(createDistributedApiRateLimitMiddleware({ pool, hmacSecret: 'c'.repeat(32), enabled: true }), async (origin) => {
    const response = await fetch(`${origin}/api/bookings/123456`, { method: 'POST' });
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { ok: false, error: 'RATE_LIMIT_SERVICE_UNAVAILABLE' });
  });
});

test('disabled limiter continues without rate-limit database calls', async () => {
  let calls = 0;
  const pool = { async query() { calls += 1; return { rows: [] }; } };
  const middleware = createDistributedApiRateLimitMiddleware({ pool, hmacSecret: 'd'.repeat(32), enabled: false });
  await withServer(middleware, async (origin) => {
    assert.equal((await fetch(`${origin}/api/bookings/123456`)).status, 404);
  });
  assert.equal(calls, 0);
});

test('enabled limiter does not consume budget on health probes', async () => {
  let calls = 0;
  const pool = { async query() { calls += 1; throw new Error('limiter must not run for probes'); } };
  const app = express();
  app.use(createDistributedApiRateLimitMiddleware({ pool, hmacSecret: 'f'.repeat(32), enabled: true }));
  app.get('/api/health', (_req, res) => res.json({ ok: true, probe: 'readiness' }));
  app.get('/api/catalog', (_req, res) => res.json({ ok: true }));
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const origin = `http://127.0.0.1:${server.address().port}`;
    const health = await fetch(`${origin}/api/health`);
    assert.equal(health.status, 200);
    assert.equal(calls, 0);
    const catalog = await fetch(`${origin}/api/catalog`);
    assert.equal(catalog.status, 503);
    assert.equal(calls, 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('enabled limiter also limits API reads', async () => {
  let calls = 0;
  const pool = { async query() { calls += 1; return { rows: [{ allowed: true, retry_after_seconds: 60, remaining: 119 }] }; } };
  const app = express();
  app.use(createDistributedApiRateLimitMiddleware({ pool, hmacSecret: 'e'.repeat(32), enabled: true }));
  app.get('/api/catalog', (_req, res) => res.json({ ok: true }));
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/catalog`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('ratelimit-limit'), '300');
    assert.equal(calls, 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('AI search receives a bounded per-subject budget', async () => {
  let observed;
  const pool = { async query(_sql, params) { observed = params; return { rows: [{ allowed: true, retry_after_seconds: 60, remaining: 29 }] }; } };
  const app = express();
  app.use(createDistributedApiRateLimitMiddleware({ pool, hmacSecret: 'h'.repeat(32), enabled: true, resolveSubject: () => 'ai-user' }));
  app.post('/api/ai/multi-agent-search', (_req, res) => res.json({ ok: true }));
  const server = createServer(app); server.listen(0, '127.0.0.1'); await once(server, 'listening');
  try { const response = await fetch(`http://127.0.0.1:${server.address().port}/api/ai/multi-agent-search`, { method: 'POST' }); assert.equal(response.status, 200); assert.equal(response.headers.get('ratelimit-limit'), '30'); assert.equal(observed[1], 30); } finally { await new Promise((resolve) => server.close(resolve)); }
});


test('authenticated users get independent buckets; anonymous calls fall back to IP', async () => {
  const hashes = [];
  const pool = { async query(_sql, params) { hashes.push(params[0]); return { rows: [{ allowed: true, retry_after_seconds: 60, remaining: 299 }] }; } };
  let subject = 'user-a';
  const middleware = createDistributedApiRateLimitMiddleware({
    pool,
    hmacSecret: 'g'.repeat(32),
    enabled: true,
    resolveSubject: () => subject,
  });
  await withServer(middleware, async (origin) => {
    await fetch(`${origin}/api/catalog`);
    subject = 'user-b';
    await fetch(`${origin}/api/catalog`);
    subject = null;
    await fetch(`${origin}/api/catalog`);
    await fetch(`${origin}/api/catalog`);
  });
  assert.equal(hashes.length, 4);
  assert.notEqual(hashes[0], hashes[1], 'two users must not share a bucket');
  assert.notEqual(hashes[1], hashes[2], 'anonymous traffic must not collide with a user bucket');
  assert.equal(hashes[2], hashes[3], 'anonymous requests from the same IP share the fallback bucket');
});


test('auth, admin and write routes use their stricter policies', async () => {
  const limits = [];
  const pool = { async query(_sql, params) { limits.push(params[1]); return { rows: [{ allowed: true, retry_after_seconds: 60, remaining: 1 }] }; } };
  const app = express();
  app.use(createDistributedApiRateLimitMiddleware({ pool, hmacSecret: 'h'.repeat(32), enabled: true }));
  app.all('/api/auth/local-dev/session', (_req, res) => res.json({ ok: true }));
  app.get('/api/admin/users', (_req, res) => res.json({ ok: true }));
  app.post('/api/bookings/abc', (_req, res) => res.json({ ok: true }));
  app.get('/api/movies/showtimes', (_req, res) => res.json({ ok: true }));
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const origin = `http://127.0.0.1:${server.address().port}`;
    await fetch(`${origin}/api/auth/local-dev/session`, { method: 'POST' });
    await fetch(`${origin}/api/admin/users`);
    await fetch(`${origin}/api/bookings/abc`, { method: 'POST' });
    await fetch(`${origin}/api/movies/showtimes`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
  assert.deepEqual(limits, [20, 300, 120, 300]);
});

test('a declared proxy hop gives each anonymous client its own bucket', async () => {
  // Cloud Run/reverse-proxy deployments terminate the connection at the proxy.
  // Express must be told the exact hop count (BOS_TRUST_PROXY_HOPS) or every
  // anonymous client shares the proxy address and one attacker exhausts the
  // public-read budget for all users.
  const hashes = [];
  const pool = { async query(_sql, params) { hashes.push(params[0]); return { rows: [{ allowed: true, retry_after_seconds: 60, remaining: 299 }] }; } };
  const app = express();
  app.set('trust proxy', 1);
  app.use(createDistributedApiRateLimitMiddleware({ pool, hmacSecret: 'i'.repeat(32), enabled: true }));
  app.get('/api/catalog', (_req, res) => res.json({ ok: true }));
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const origin = `http://127.0.0.1:${server.address().port}`;
    await fetch(`${origin}/api/catalog`, { headers: { 'x-forwarded-for': '203.0.113.7' } });
    await fetch(`${origin}/api/catalog`, { headers: { 'x-forwarded-for': '198.51.100.9' } });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
  assert.equal(hashes.length, 2);
  assert.notEqual(hashes[0], hashes[1], 'two proxied clients must not share one bucket');
});
