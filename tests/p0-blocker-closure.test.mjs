import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const server = fs.readFileSync(`${root}/server.ts`, 'utf8');
const deployChecklist = fs.readFileSync(`${root}/deploy/CHECKLIST.md`, 'utf8');
const manifest = JSON.parse(fs.readFileSync(`${root}/docs/ai/pending-migrations/MANIFEST.json`, 'utf8'));

test('API health is registered before static fallback and has a canonical deployment contract', () => {
  const health = server.indexOf("app.get(['/api/health', '/api/ready', '/health']");
  const staticServing = server.indexOf('app.use(staticCompression(distPath))');
  assert.ok(health >= 0, 'Express API must register /api/health');
  assert.ok(staticServing >= 0, 'Express server must have a static fallback');
  assert.ok(health < staticServing, 'static fallback must not shadow /api/health');
  assert.match(deployChecklist, /GET \/api\/health/);
  assert.match(deployChecklist, /VITE_NATIVE_API_ORIGIN/);
});

test('pending migration package cannot be appended ahead of the applied ledger head', () => {
  const latestApplied = '20261213090000';
  const versions = manifest.migrations.map((migration) => migration.version);
  assert.ok(versions.some((version) => version < latestApplied));
  assert.equal(manifest.retimestamp.required, true);
  assert.deepEqual(manifest.retimestamp.proposed, {
    '20261211000000': '20261216000000',
    '20261214000000': '20261216000100',
    '20261215000000': '20261216000200',
  });
  assert.equal(manifest.approval.approvalRecordPresent, false);
});

test('production identity remains explicit and server-only configuration is not copied to the browser', () => {
  const productionEnv = fs.readFileSync(`${root}/deploy/env.production.example`, 'utf8');
  assert.match(productionEnv, /^BOS_PRODUCTION_SUPABASE_PROJECT_ID=obkfgxjzlscungkhbyvq$/m);
  assert.match(productionEnv, /^SUPABASE_SECRET_KEY=/m);
  assert.doesNotMatch(productionEnv, /^VITE_SUPABASE_SECRET_KEY=/m);
});
