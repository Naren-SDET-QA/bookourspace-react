import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = path.join(ROOT, 'supabase/MIGRATION_MANIFEST.json');
const EVIDENCE_ROOT = path.join(ROOT, 'docs/release/evidence/hosted-readonly');

// Use the newest recorded hosted-ledger evidence rather than one hardcoded
// snapshot: a stale snapshot would silently under-count pending migrations.
function newestHostedLedger() {
  const candidates = [];
  if (!existsSync(EVIDENCE_ROOT)) return null;
  for (const entry of readdirSync(EVIDENCE_ROOT, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const candidate = path.join(EVIDENCE_ROOT, entry.name, 'hosted-migration-ledger.json');
    if (existsSync(candidate)) candidates.push(candidate);
  }
  if (candidates.length === 0) return null;
  return candidates
    .map((file) => ({ file, mtime: statSync(file).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime)[0].file;
}
const VALIDATOR = path.join(ROOT, 'supabase/tests/validate_pending_production_migrations.sh');
const RUNBOOK = path.join(ROOT, 'docs/release/evidence/hosted-readonly/forward-grant-apply-runbook.md');

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

test('pending-migration validator pins the actual bytes of every file it names', () => {
  const script = readFileSync(VALIDATOR, 'utf8');
  const vars = Object.fromEntries(
    [...script.matchAll(/^([A-Z_]+)='([^']+)'/gm)].map(([, name, value]) => [name, value]),
  );
  const pins = [...script.matchAll(/expect_sha\s+"\$([A-Z_]+)"\s+'([0-9a-f]{64})'/g)];
  assert.ok(pins.length >= 9, `expected at least 9 pinned migrations, found ${pins.length}`);
  for (const [, varName, expected] of pins) {
    const file = vars[varName];
    assert.ok(file, `validator pin references unknown variable ${varName}`);
    const absolute = path.join(ROOT, file);
    assert.equal(sha256(absolute), expected, `stale validator pin for ${file}`);
  }
});

test('pending-migration validator covers every locally pending migration', () => {
  const ledger = newestHostedLedger();
  assert.ok(ledger, 'no hosted migration-ledger evidence file exists');
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  const hosted = JSON.parse(readFileSync(ledger, 'utf8'));
  const local = new Set(manifest.migrations.map((m) => m.version));
  const applied = new Set(hosted.map((row) => row.version));
  const pending = [...local].filter((version) => !applied.has(version)).sort();
  assert.ok(pending.length > 0, 'evidence shows at least one local-only migration');

  const script = readFileSync(VALIDATOR, 'utf8');
  const referenced = new Set(
    [...script.matchAll(/2026\d{10}/g)].map((match) => match[0]),
  );
  const missing = pending.filter((version) => !referenced.has(version));
  assert.deepEqual(
    missing,
    [],
    `validator must reference every pending migration; missing: ${missing.join(', ')}`,
  );
});

test('owner runbook pins the actual SHA-256 of every migration it names', () => {
  const runbook = readFileSync(RUNBOOK, 'utf8');
  const files = new Set(
    [...runbook.matchAll(/supabase\/migrations\/([^`\s]+\.sql)/g)].map((match) => match[1]),
  );
  assert.ok(files.size > 0, 'runbook must name its migrations');
  for (const name of files) {
    const absolute = path.join(ROOT, 'supabase/migrations', name);
    const hash = sha256(absolute);
    assert.ok(
      runbook.includes(hash),
      `runbook does not pin the current SHA-256 of ${name} (${hash})`,
    );
  }
});
