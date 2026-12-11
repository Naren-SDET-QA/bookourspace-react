#!/usr/bin/env node
/**
 * Rate-limited API load smoke test.
 * Usage: BASE_URL=http://127.0.0.1:3011 CONCURRENCY=200 node scripts/rate-limit-load-test.mjs
 */
const base = String(process.env.BASE_URL || 'http://127.0.0.1:3011').replace(/\/$/, '');
const concurrency = Math.max(1, Number(process.env.CONCURRENCY || 200));
const path = process.env.PATH_TO_TEST || '/api/movies/showtimes';

const session = await fetch(`${base}/api/auth/local-dev/session`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ role: 'super_admin' }),
});
if (session.status !== 200) {
  console.error(`Local session unavailable (HTTP ${session.status}).`);
  process.exit(2);
}
const { sessionToken } = await session.json();
const started = performance.now();
const results = await Promise.all(
  Array.from({ length: concurrency }, async () => {
    const begin = performance.now();
    try {
      const response = await fetch(`${base}${path}`, { headers: { Authorization: `Bearer ${sessionToken}` } });
      await response.text();
      return { status: response.status, ms: performance.now() - begin };
    } catch (error) {
      return { status: 0, ms: performance.now() - begin, error: String(error?.message || error) };
    }
  }),
);
const totalMs = performance.now() - started;
const sorted = results.map((item) => item.ms).sort((a, b) => a - b);
const pct = (p) => Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]);
const statuses = {};
for (const item of results) statuses[item.status] = (statuses[item.status] || 0) + 1;
const failures = results.filter((item) => item.status !== 200);
console.log(JSON.stringify({
  path,
  requests: results.length,
  totalMs: Math.round(totalMs),
  rps: Math.round((results.length / totalMs) * 1000),
  p50Ms: pct(0.5),
  p95Ms: pct(0.95),
  maxMs: pct(1),
  statuses,
  failures: failures.length,
}, null, 2));
if (failures.length) process.exit(1);
