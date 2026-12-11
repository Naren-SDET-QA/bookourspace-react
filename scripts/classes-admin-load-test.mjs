#!/usr/bin/env node
/**
 * Classes admin queue load smoke test.
 * Usage: BASE_URL=http://127.0.0.1:3011 CONCURRENCY=25 node scripts/classes-admin-load-test.mjs
 */
const base = String(process.env.BASE_URL || 'http://127.0.0.1:3011').replace(/\/$/, '');
const concurrency = Math.max(1, Number(process.env.CONCURRENCY || 25));

const session = await fetch(`${base}/api/auth/local-dev/session`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ role: 'super_admin' }),
});
if (session.status !== 200) {
  console.error(`Local super-admin session unavailable (HTTP ${session.status}).`);
  process.exit(2);
}
const { sessionToken } = await session.json();
const headers = { Authorization: `Bearer ${sessionToken}` };
const paths = [
  '/api/admin/classes/batches?status=pending_approval',
  '/api/admin/classes/batches?status=active',
];

const started = performance.now();
const results = await Promise.all(
  Array.from({ length: concurrency }).flatMap(() =>
    paths.map(async (path) => {
      const begin = performance.now();
      try {
        const response = await fetch(`${base}${path}`, { headers });
        await response.text();
        return { path, status: response.status, ms: performance.now() - begin };
      } catch (error) {
        return { path, status: 0, ms: performance.now() - begin, error: String(error?.message || error) };
      }
    }),
  ),
);
const totalMs = performance.now() - started;
const sorted = results.map((item) => item.ms).sort((a, b) => a - b);
const pct = (p) => Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]);
const failures = results.filter((item) => item.status !== 200);
const summary = {
  base,
  concurrency,
  requests: results.length,
  totalMs: Math.round(totalMs),
  rps: Math.round((results.length / totalMs) * 1000),
  avgMs: Math.round(sorted.reduce((sum, ms) => sum + ms, 0) / sorted.length),
  p50Ms: pct(0.5),
  p95Ms: pct(0.95),
  maxMs: pct(1),
  statuses: [...new Set(results.map((item) => item.status))],
  failures: failures.length,
};
console.log(JSON.stringify(summary, null, 2));
if (failures.length) {
  console.error(JSON.stringify(failures.slice(0, 5), null, 2));
  process.exit(1);
}
