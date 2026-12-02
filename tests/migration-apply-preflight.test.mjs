/**
 * Regression coverage for the double-apply preflight.
 *
 * `20261129100000_application_session_revocations.sql` is single-shot: a second
 * apply raises `policy ... already exists`. The guard refuses that second apply
 * locally, before any hosted window, and the migration file itself stays
 * byte-identical to its pinned manifest checksum.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { REPO_ROOT, provisionStagedDatabase } from './lib/disposable-postgres.mjs';
import {
  assertManifestChecksums,
  classifyDoubleApply,
  runApplyPreflight,
} from '../scripts/migration-apply-preflight.mjs';

const adminUrl = process.env.BOS_TEST_PG_ADMIN_URL || '';
const DB_SKIP = adminUrl ? false : 'requires the disposable PostgreSQL that `npm test` starts';

const MIGRATIONS_DIR = path.join(REPO_ROOT, 'supabase', 'migrations');
const REVOCATIONS = path.join(MIGRATIONS_DIR, '20261129100000_application_session_revocations.sql');
const CAMPAIGNS = path.join(MIGRATIONS_DIR, '20261130120000_advertisement_campaigns.sql');
const MANIFEST_PATH = path.join(REPO_ROOT, 'supabase', 'MIGRATION_MANIFEST.json');

function tempStatePath() {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bos-preflight-state.')), 'window.json');
}

test('apply preflight refuses a hosted target before touching any database', () => {
  assert.throws(
    () =>
      runApplyPreflight({
        connectionString: 'postgresql://postgres:secret@db.obkfgxjzlscungkhbyvq.supabase.co:5432/postgres',
        candidateFiles: [REVOCATIONS],
        statePath: tempStatePath(),
      }),
    /DRY_RUN_REMOTE_REFUSED/,
  );
  assert.throws(
    () =>
      runApplyPreflight({
        connectionString: 'postgresql://postgres:secret@aws-0-ap-south-1.pooler.supabase.com:5432/postgres',
        candidateFiles: [REVOCATIONS],
        statePath: tempStatePath(),
      }),
    /DRY_RUN_REMOTE_REFUSED/,
  );
});

test('apply preflight refuses a migration whose bytes drifted from the pinned manifest', () => {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const pinnedEntry = manifest.migrations.find((m) => m.file.endsWith('20261129100000_application_session_revocations.sql'));
  assert.ok(pinnedEntry, 'the session revocation migration must stay pinned in the manifest');

  const candidate = {
    file: pinnedEntry.file,
    absolutePath: REVOCATIONS,
    name: path.basename(REVOCATIONS),
    version: '20261129100000',
  };
  assert.doesNotThrow(() => assertManifestChecksums({ candidates: [candidate], manifest }), 'the committed migration must match its pin');

  const driftedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bos-preflight-drift.'));
  const drifted = path.join(driftedDir, path.basename(REVOCATIONS));
  fs.writeFileSync(drifted, `${fs.readFileSync(REVOCATIONS, 'utf8')}\n-- softened to "if not exists" would be a rewrite\n`);

  assert.throws(
    () => assertManifestChecksums({ candidates: [{ ...candidate, absolutePath: drifted }], manifest }),
    /PREFLIGHT_CHECKSUM_MISMATCH/,
  );
});

test('apply preflight refuses a second apply of the single-shot session revocation migration', { skip: DB_SKIP }, async () => {
  const staged = await provisionStagedDatabase({
    adminUrl,
    database: `bos_preflight_${process.pid}`,
    stopBefore: '20261129100000_application_session_revocations.sql',
  });
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bos-preflight-state.'));
  try {
    const revocationSql = fs.readFileSync(REVOCATIONS, 'utf8');

    const classified = classifyDoubleApply({
      connectionString: staged.url,
      sql: revocationSql,
      filename: path.basename(REVOCATIONS),
    });
    assert.equal(classified.classification, 'single-shot');
    assert.match(classified.detail, /already exists/i);

    const idempotent = classifyDoubleApply({
      connectionString: staged.url,
      sql: fs.readFileSync(CAMPAIGNS, 'utf8'),
      filename: path.basename(CAMPAIGNS),
    });
    assert.equal(idempotent.classification, 'idempotent');

    const windowState = path.join(stateDir, 'window.json');
    const first = runApplyPreflight({
      connectionString: staged.url,
      candidateFiles: [REVOCATIONS],
      statePath: windowState,
    });
    assert.equal(first.migrations[0].classification, 'single-shot');
    assert.ok(fs.existsSync(windowState), 'a passing preflight must record its window claim');

    // Same window, same version: refused even though nothing was committed.
    assert.throws(
      () =>
        runApplyPreflight({
          connectionString: staged.url,
          candidateFiles: [REVOCATIONS],
          statePath: windowState,
        }),
      /DOUBLE_APPLY_REFUSED: .*already attempted/,
    );

    // A fresh window is still allowed while the target has never applied it.
    const freshWindow = runApplyPreflight({
      connectionString: staged.url,
      candidateFiles: [REVOCATIONS],
      statePath: path.join(stateDir, 'fresh-window.json'),
      newWindow: true,
    });
    assert.equal(freshWindow.migrations[0].classification, 'single-shot');

    // Once the migration really is applied, even a fresh window is refused:
    // this is the exact 2026-12-01 failure mode, caught before the apply.
    staged.applyRemaining();
    assert.throws(
      () =>
        runApplyPreflight({
          connectionString: staged.url,
          candidateFiles: [REVOCATIONS],
          statePath: path.join(stateDir, 'after-commit.json'),
          newWindow: true,
        }),
      /DOUBLE_APPLY_REFUSED: .*already applied/,
    );

    // The automation contract: a refusal exits 2 so a hosted window script can
    // abort, and the message names the migration.
    const cli = spawnSync(
      process.execPath,
      [
        path.join(REPO_ROOT, 'scripts', 'migration-apply-preflight.mjs'),
        '--target',
        staged.url,
        '--migration',
        REVOCATIONS,
        '--state',
        path.join(stateDir, 'cli.json'),
      ],
      { cwd: REPO_ROOT, encoding: 'utf8' },
    );
    assert.equal(cli.status, 2, `expected refusal exit code, got ${cli.status}: ${cli.stderr}`);
    assert.match(cli.stderr, /DOUBLE_APPLY_REFUSED/);
  } finally {
    staged.drop();
  }
});
