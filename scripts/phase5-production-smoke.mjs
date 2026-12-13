#!/usr/bin/env node
/**
 * Phase 5 production smoke harness (read-only, guarded).
 *
 * This script is intentionally NOT executed against production in Phase 5:
 * no owner authorization, canonical API origin or smoke session credentials
 * were provided. It exists so the approved rollout can run a non-mutating
 * smoke test with a single command, and it refuses unsafe configurations.
 *
 * Usage (only after explicit production authorization):
 *   BOS_SMOKE_CONFIRM=1 \
 *   BOS_SMOKE_ORIGIN='https://<approved-api-host>' \
 *   BOS_SMOKE_SESSION_TOKEN='<authenticated app session>' \
 *   node scripts/phase5-production-smoke.mjs
 *
 * Dry run (no network, safe):
 *   node scripts/phase5-production-smoke.mjs --dry-run
 *
 * It performs only GET requests and one read-only AI search POST. It never
 * mutates bookings, payments, inventory, profiles or memory.
 */
import fs from 'node:fs';

const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const origin = process.env.BOS_SMOKE_ORIGIN || '';
const sessionToken = process.env.BOS_SMOKE_SESSION_TOKEN || '';
const confirmed = process.env.BOS_SMOKE_CONFIRM === '1';
const outputPath = process.env.BOS_SMOKE_OUTPUT || 'docs/ai/PHASE5_SMOKE_RESULTS.json';

function fail(code, detail = {}) {
  console.log(JSON.stringify({ ok: false, error: code, ...detail }));
  process.exit(2);
}

function assertSafeTarget() {
  let parsed;
  try { parsed = new URL(origin); } catch { fail('SMOKE_ORIGIN_REQUIRED', { hint: 'provide the approved canonical HTTPS API origin' }); }
  if (parsed.protocol !== 'https:') fail('SMOKE_ORIGIN_MUST_BE_HTTPS');
  if (/(^|\.)localhost$|^127\.|^::1$/.test(parsed.hostname)) fail('SMOKE_ORIGIN_MUST_NOT_BE_LOCAL');
  if (parsed.pathname !== '/' && parsed.pathname !== '') fail('SMOKE_ORIGIN_MUST_HAVE_NO_PATH');
  if (!confirmed) fail('SMOKE_CONFIRMATION_REQUIRED', { hint: 'set BOS_SMOKE_CONFIRM=1 only after explicit production authorization' });
  if (!sessionToken) fail('SMOKE_SESSION_TOKEN_REQUIRED', { hint: 'provide an authenticated production session; never invent one' });
  return parsed.origin;
}

const plannedRequests = [
  { name: 'health', method: 'GET', path: '/api/health', auth: false },
  { name: 'auth-session', method: 'GET', path: '/api/auth/me', auth: true },
  { name: 'protected-marketplace', method: 'GET', path: '/api/auth/protected/marketplace', auth: true },
  { name: 'booking-read', method: 'GET', path: '/api/isolation/bookings', auth: true, optional: true },
  { name: 'ai-policy-search', method: 'POST', path: '/api/ai/multi-agent-search', auth: true, body: { query: 'what is the refund policy?', language: 'en' } },
  { name: 'ai-insufficient-evidence', method: 'POST', path: '/api/ai/multi-agent-search', auth: true, body: { query: 'helicopter charter in Dubai', language: 'en' } },
  { name: 'ai-escalations-read', method: 'GET', path: '/api/ai/escalations', auth: true },
  { name: 'ai-ingestion-jobs-read', method: 'GET', path: '/api/ai/knowledge/jobs', auth: true },
];

async function call(base, request) {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(`${base}${request.path}`, {
      method: request.method,
      headers: {
        Accept: 'application/json',
        ...(request.body ? { 'content-type': 'application/json' } : {}),
        ...(request.auth ? { Authorization: `Bearer ${sessionToken}` } : {}),
      },
      ...(request.body ? { body: JSON.stringify(request.body) } : {}),
      signal: controller.signal,
    });
    const text = await response.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* non-JSON health responses */ }
    return { status: response.status, latencyMs: Date.now() - started, json };
  } catch (error) {
    return { status: 0, latencyMs: Date.now() - started, error: error?.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK_ERROR' };
  } finally {
    clearTimeout(timer);
  }
}

function evaluate(name, result) {
  if (name === 'health') return result.status === 200;
  if (name === 'ai-policy-search') return result.status === 200 || result.status === 503; // 503 tolerated if AI disabled
  if (name === 'ai-insufficient-evidence') {
    return result.status === 200 && result.json?.insufficientEvidence === true && (result.json?.sources || []).length === 0;
  }
  return result.status === 200;
}

async function main() {
  if (dryRun) {
    const config = {
      originConfigured: Boolean(origin),
      originValid: (() => { try { const parsed = new URL(origin); return parsed.protocol === 'https:' && !/localhost|127\.0\.0\.1/.test(parsed.hostname); } catch { return false; } })(),
      sessionTokenConfigured: Boolean(sessionToken),
      confirmationConfigured: confirmed,
      plannedRequests,
    };
    const safe = config.originValid && config.sessionTokenConfigured && config.confirmationConfigured;
    console.log(JSON.stringify({ ok: true, dryRun: true, safeToRun: safe, ...config }, null, 2));
    process.exitCode = safe ? 0 : 2;
    return;
  }

  const base = assertSafeTarget();
  const results = [];
  for (const request of plannedRequests) {
    const result = await call(base, request);
    const pass = evaluate(request.name, result);
    results.push({
      name: request.name,
      method: request.method,
      path: request.path,
      status: result.status,
      latencyMs: result.latencyMs,
      pass,
      ...(request.optional && !pass ? { skipped: true } : {}),
      ...(result.error ? { error: result.error } : {}),
    });
  }
  const failed = results.filter((item) => !item.pass && !item.skipped);
  const payload = {
    ok: failed.length === 0,
    dryRun: false,
    origin: base,
    generatedAt: new Date().toISOString(),
    results,
    failed: failed.map((item) => item.name),
    notes: [
      'Read-only smoke: no booking/payment/inventory write was performed.',
      'Payment authorization and settlement are verified by the deterministic services and were not exercised here.',
      'AI-disabled environments may return 503 for AI search; that is tolerated for the policy check but insufficient-evidence must stay honest.',
    ],
  };
  fs.writeFileSync(outputPath, JSON.stringify(payload, null, 2));
  console.log(JSON.stringify(payload, null, 2));
  process.exitCode = failed.length === 0 ? 0 : 1;
}

main();
