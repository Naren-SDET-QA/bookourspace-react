import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import {
  assertProductionSupabaseEnvironment,
  DEVELOPMENT_SUPABASE_PROJECT_REFS,
  isDevelopmentSupabaseProjectRef,
  PRODUCTION_SUPABASE_PROJECT_ID_VAR,
} from '../src/server/supabaseProductionGuard.ts';

// Environment correction: the Mumbai Supabase project is production-only.
const SHARED_REF = 'obkfgxjzlscungkhbyvq';
const LEGACY_REF = 'ezrxykyocgbolpaebnqx';
const RETIRED_REF = 'sfoizxarbljhldmkgsma';
const OTHER_REF = 'productionreferenc01';

const productionEnvironment = (overrides = {}) => ({
  NODE_ENV: 'production',
  [PRODUCTION_SUPABASE_PROJECT_ID_VAR]: SHARED_REF,
  SUPABASE_PROJECT_ID: SHARED_REF,
  SUPABASE_URL: `https://${SHARED_REF}.supabase.co`,
  VITE_SUPABASE_PROJECT_ID: SHARED_REF,
  VITE_SUPABASE_URL: `https://${SHARED_REF}.supabase.co`,
  ...overrides,
});

test('the shared project is production, and only legacy refs are development', () => {
  assert.equal(isDevelopmentSupabaseProjectRef(SHARED_REF), false);
  for (const ref of DEVELOPMENT_SUPABASE_PROJECT_REFS) {
    assert.equal(isDevelopmentSupabaseProjectRef(ref), true, ref);
  }
  assert.deepEqual([...DEVELOPMENT_SUPABASE_PROJECT_REFS].sort(), [LEGACY_REF, RETIRED_REF].sort());
  assert.equal(isDevelopmentSupabaseProjectRef(''), false);
});

test('non-production environments are unaffected by the guard', () => {
  assert.doesNotThrow(() =>
    assertProductionSupabaseEnvironment({
      NODE_ENV: 'development',
      VITE_SUPABASE_PROJECT_ID: SHARED_REF,
      VITE_SUPABASE_URL: `https://${SHARED_REF}.supabase.co`,
      VITE_SUPABASE_DEVELOPMENT_PROJECT_ID: SHARED_REF,
    }),
  );
  assert.equal(assertProductionSupabaseEnvironment({ NODE_ENV: 'test' }).projectId, '');
});

test('production fails closed without an explicit project reference', () => {
  assert.throws(() => assertProductionSupabaseEnvironment({ NODE_ENV: 'production' }), /PRODUCTION_SUPABASE_PROJECT_ID_REQUIRED/);
  assert.throws(
    () => assertProductionSupabaseEnvironment({ NODE_ENV: 'production', SUPABASE_PROJECT_ID: SHARED_REF }),
    /PRODUCTION_SUPABASE_PROJECT_ID_REQUIRED/,
  );
});

test('production refuses the production project when designated as development', () => {
  assert.throws(
    () => assertProductionSupabaseEnvironment(productionEnvironment({ VITE_SUPABASE_DEVELOPMENT_PROJECT_ID: SHARED_REF })),
    /PRODUCTION_SUPABASE_TARGET_IS_DEVELOPMENT/,
  );
});

test('production refuses legacy and retired development projects in every variable', () => {
  for (const ref of [LEGACY_REF, RETIRED_REF]) {
    for (const variable of ['SUPABASE_PROJECT_ID', 'VITE_SUPABASE_PROJECT_ID']) {
      assert.throws(
        () => assertProductionSupabaseEnvironment(productionEnvironment({ [variable]: ref })),
        /PRODUCTION_SUPABASE_TARGET_IS_DEVELOPMENT/,
        `${variable} must not name ${ref}`,
      );
    }
    for (const variable of ['SUPABASE_URL', 'VITE_SUPABASE_URL']) {
      assert.throws(
        () => assertProductionSupabaseEnvironment(productionEnvironment({ [variable]: `https://${ref}.supabase.co` })),
        /PRODUCTION_SUPABASE_TARGET_IS_DEVELOPMENT/,
        `${variable} must not point at ${ref}`,
      );
    }
    assert.throws(
      () =>
        assertProductionSupabaseEnvironment({
          ...productionEnvironment(),
          [PRODUCTION_SUPABASE_PROJECT_ID_VAR]: ref,
          SUPABASE_PROJECT_ID: ref,
          SUPABASE_URL: `https://${ref}.supabase.co`,
          VITE_SUPABASE_PROJECT_ID: ref,
          VITE_SUPABASE_URL: `https://${ref}.supabase.co`,
        }),
      /PRODUCTION_SUPABASE_TARGET_IS_DEVELOPMENT/,
    );
  }
});

test('production refuses disagreeing Supabase variables and invalid refs', () => {
  assert.throws(
    () => assertProductionSupabaseEnvironment(productionEnvironment({ SUPABASE_PROJECT_ID: OTHER_REF })),
    /PRODUCTION_SUPABASE_PROJECT_ID_CONFLICT:SUPABASE_PROJECT_ID=productionreferenc01/,
  );
  assert.throws(
    () => assertProductionSupabaseEnvironment(productionEnvironment({ VITE_SUPABASE_URL: `https://${OTHER_REF}.supabase.co` })),
    /PRODUCTION_SUPABASE_PROJECT_ID_CONFLICT/,
  );
  assert.throws(
    () => assertProductionSupabaseEnvironment(productionEnvironment({ [PRODUCTION_SUPABASE_PROJECT_ID_VAR]: 'Bad Ref' })),
    /PRODUCTION_SUPABASE_PROJECT_ID_INVALID/,
  );
});

test('the production server invokes the guard before listening', async () => {
  const source = await readFile(new URL('../server.ts', import.meta.url), 'utf8');
  const guard = source.indexOf('assertProductionSupabaseEnvironment();');
  const listen = source.indexOf('httpServer.listen(');
  assert.notEqual(guard, -1);
  assert.notEqual(listen, -1);
  assert.ok(guard < listen, 'the guard must run before the HTTP listener');
});

test('deployment configuration never names a legacy development project', async () => {
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
  const deployDirectory = path.join(root, 'deploy');
  const extensions = new Set(['.yaml', '.yml', '.example', '.md', '.sh', '.py', '.json']);

  const walk = async (directory) => {
    const entries = await readdir(directory, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) files.push(...(await walk(full)));
      else if (extensions.has(path.extname(entry.name))) files.push(full);
    }
    return files;
  };

  const files = await walk(deployDirectory);
  assert.ok(files.length > 0);

  for (const file of files) {
    const contents = await readFile(file, 'utf8');
    for (const ref of DEVELOPMENT_SUPABASE_PROJECT_REFS) {
      assert.equal(contents.includes(ref), false, `${path.relative(root, file)} must not name the legacy project ${ref}`);
    }
  }

  const validator = path.join(deployDirectory, 'cloudrun/validate-apply-substitutions.sh');
  const rejected = spawnSync('bash', [validator], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, SUPABASE_PROJECT_ID: LEGACY_REF, APP_URL: 'https://bookourspace.example', SUPABASE_PUBLISHABLE_KEY: 'test-public-key' },
  });
  assert.equal(rejected.status, 2, 'the apply-time validator must reject a legacy development project');
  assert.match(rejected.stderr, /development project/);
});

test('the production template declares the production project explicitly', async () => {
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
  const productionEnv = await readFile(path.join(root, 'deploy/env.production.example'), 'utf8');
  assert.match(productionEnv, /^BOS_PRODUCTION_SUPABASE_PROJECT_ID=obkfgxjzlscungkhbyvq$/m);
  assert.match(productionEnv, /^VITE_SUPABASE_URL=https:\/\/obkfgxjzlscungkhbyvq\.supabase\.co$/m);
  assert.match(productionEnv, /^SUPABASE_PROJECT_ID=obkfgxjzlscungkhbyvq$/m);
  // The Mumbai project is production-only, and production must not be asked
  // for a development allowlist that no deployment supplies.
  assert.match(productionEnv, /PRODUCTION Supabase project/);
  assert.match(productionEnv, /allowlist is required/, 'production must not be told to supply a development allowlist');
  assert.doesNotMatch(productionEnv, /VITE_SUPABASE_DEVELOPMENT_PROJECT_ID/);
  assert.doesNotMatch(productionEnv, /DEVELOPMENT ONLY/);
});

test('the production data plane must describe the declared production project', () => {
  const poolerDsn = `postgresql://postgres.${SHARED_REF}:%2Apassword@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=verify-full`;
  assert.doesNotThrow(() =>
    assertProductionSupabaseEnvironment(productionEnvironment({ BOS_LISTINGS_DATABASE_URL: poolerDsn })),
  );

  const directDsn = `postgresql://postgres:password@db.${SHARED_REF}.supabase.co:5432/postgres?sslmode=verify-full`;
  assert.doesNotThrow(() =>
    assertProductionSupabaseEnvironment(productionEnvironment({ BOS_LISTINGS_DATABASE_URL: directDsn })),
  );

  // A retired/legacy project DSN is refused even when every Supabase URL says
  // production.
  for (const ref of [LEGACY_REF, RETIRED_REF]) {
    const legacyDsn = `postgresql://postgres.${ref}:password@aws-0-ap-south-1.pooler.supabase.com:5432/postgres`;
    assert.throws(
      () => assertProductionSupabaseEnvironment(productionEnvironment({ BOS_LISTINGS_DATABASE_URL: legacyDsn })),
      /PRODUCTION_SUPABASE_TARGET_IS_DEVELOPMENT/,
      `${ref} must be refused`,
    );
  }

  // A different Supabase project contradicts the declared target.
  const otherDsn = `postgresql://postgres.${OTHER_REF}:password@aws-0-ap-south-1.pooler.supabase.com:5432/postgres`;
  assert.throws(
    () => assertProductionSupabaseEnvironment(productionEnvironment({ BOS_LISTINGS_DATABASE_URL: otherDsn })),
    /PRODUCTION_SUPABASE_PROJECT_ID_CONFLICT/,
  );

  // A non-Supabase host is not this guard's concern.
  assert.doesNotThrow(() =>
    assertProductionSupabaseEnvironment(
      productionEnvironment({ BOS_LISTINGS_DATABASE_URL: 'postgresql://app:pw@db.internal.example:5432/bos?sslmode=verify-full' }),
    ),
  );
});
