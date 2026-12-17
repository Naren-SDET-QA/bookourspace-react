#!/usr/bin/env node
/**
 * Fail-closed production evidence gate.
 *
 * This consumes an owner-supplied, secret-free evidence JSON file. It never
 * contacts Supabase/providers, performs writes, runs migrations, or treats
 * missing evidence as success.
 *
 * Usage: node scripts/production-evidence-preflight.mjs --evidence <file>
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const EXPECTED_PRODUCTION_REF = 'obkfgxjzlscungkhbyvq';
const here = path.dirname(fileURLToPath(import.meta.url));

function arg(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : null;
}

function usage() {
  console.error('usage: node scripts/production-evidence-preflight.mjs --evidence <secret-free.json>');
  process.exit(2);
}

const evidencePath = arg('--evidence');
if (!evidencePath || process.argv.includes('--help')) usage();

const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail });
let evidence;
try {
  evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
} catch (error) {
  console.error(`BLOCKED: cannot read evidence artifact (${error.code ?? 'invalid JSON'})`);
  process.exit(2);
}

check('production target identity', evidence.production?.projectRef === EXPECTED_PRODUCTION_REF,
  `expected owner-declared project ref ${EXPECTED_PRODUCTION_REF}`);
check('evidence freshness', typeof evidence.capturedAt === 'string' && Boolean(Date.parse(evidence.capturedAt)),
  'evidence must include capturedAt ISO timestamp');

const gates = [
  ['migration ledger', evidence.database?.migrationLedger],
  ['database security', evidence.database?.security],
  ['LOGIN incident remediation', evidence.database?.loginIncident],
  ['backup/PITR', evidence.recovery],
  ['payments', evidence.providers?.razorpay],
  ['external providers', evidence.providers?.external],
  ['Android release', evidence.native?.android],
  ['iOS release', evidence.native?.ios],
  ['deployment/operations', evidence.operations],
];
for (const [name, item] of gates) {
  check(name, item?.status === 'VERIFIED' && item?.evidenceId && item?.verifiedAt,
    item?.status === 'VERIFIED' ? 'verified evidenceId and verifiedAt are required' : 'missing or non-verified evidence');
}

const serialized = JSON.stringify(evidence);
check('secret-free evidence artifact', !/(service[_-]?role|secret|password|private[_-]?key|access[_-]?token|api[_-]?key)\s*[:=]\s*["'][^"']+/i.test(serialized),
  'artifact must contain metadata only, never credential values');

for (const item of checks) console.log(`${item.ok ? 'PASS' : 'BLOCKED'}: ${item.name} — ${item.detail}`);
const blocked = checks.filter((item) => !item.ok);
console.log(`SUMMARY: ${checks.length - blocked.length} passed, ${blocked.length} blocked`);
process.exitCode = blocked.length ? 1 : 0;
