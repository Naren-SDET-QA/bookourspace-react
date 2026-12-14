import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Pool } from 'pg';
import { startDisposablePostgres } from './lib/disposable-postgres.mjs';
import { LoginBrandingRepository } from '../src/server/loginBrandingRepository.ts';
import { LOGIN_BRANDING_DEFAULTS } from '../src/lib/loginBranding.ts';

const ADMIN = '00000000-0000-4000-8000-00000000a001';
const CUSTOMER = '00000000-0000-4000-8000-00000000c001';
let db;
let pool;
let repo;

before(async () => {
  db = await startDisposablePostgres({ dirPrefix: 'bos-login-brand.', database: 'login_brand' });
  pool = new Pool({ connectionString: db.url });
  await pool.query(fs.readFileSync('docs/ai/pending-migrations/20261216000300_login_branding_config.sql', 'utf8'));
  await pool.query(`insert into auth.users (id,email) values ($1,'brand.admin@test'),($2,'brand.customer@test') on conflict (id) do nothing`, [ADMIN, CUSTOMER]);
  await pool.query(`update public.profiles set role='admin', account_status='active' where id=$1`, [ADMIN]);
  repo = new LoginBrandingRepository(pool, '');
});

after(async () => {
  if (pool) await pool.end();
  if (db) db.stop();
});

async function asRole(userId, work) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query('set local role authenticated');
    await client.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: userId, role: 'authenticated' })]);
    const result = await work(client);
    await client.query('rollback');
    return result;
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

test('real PostgreSQL: draft/publish/restore lifecycle and metadata', async () => {
  const initial = await repo.getPublished();
  assert.equal(initial.source, 'defaults');

  const saved = await repo.saveDraft(ADMIN, { ...LOGIN_BRANDING_DEFAULTS, heading: 'Welcome to BOS' });
  assert.equal(saved.draft.heading, 'Welcome to BOS');
  assert.equal(saved.published.heading, LOGIN_BRANDING_DEFAULTS.heading);
  assert.equal(saved.source, 'database');

  const published = await repo.publish(ADMIN);
  assert.equal(published.published.heading, 'Welcome to BOS');
  assert.equal(published.meta.version, 1);
  assert.ok(published.meta.publishedAt);
  assert.ok(published.meta.publishedBy);

  const publicState = await repo.getPublished();
  assert.equal(publicState.published.heading, 'Welcome to BOS');

  const restored = await repo.restoreDefaults(ADMIN);
  assert.equal(restored.published.heading, LOGIN_BRANDING_DEFAULTS.heading);
  assert.equal(restored.meta.version, 2);
});

test('real PostgreSQL: RLS and grants only expose branding reads to active admins', async () => {
  await repo.publish(ADMIN, { ...LOGIN_BRANDING_DEFAULTS, heading: 'Admin Preview Heading' });

  const adminRows = await asRole(ADMIN, async (client) => (await client.query('select count(*)::int as count from public.login_branding_config')).rows);
  assert.equal(adminRows[0].count, 1);

  const customerRows = await asRole(CUSTOMER, async (client) => (await client.query('select count(*)::int as count from public.login_branding_config')).rows);
  assert.equal(customerRows[0].count, 0);

  await assert.rejects(asRole(ADMIN, async (client) => {
    await client.query(`update public.login_branding_config set draft = '{}'::jsonb where id = 'default'`);
  }), /permission denied/i);

  const grants = await pool.query(
    `select grantee, string_agg(privilege_type, ',' order by privilege_type) as privileges
       from information_schema.role_table_grants
      where table_name = 'login_branding_config' and grantee in ('anon','authenticated','service_role')
      group by grantee order by grantee`,
  );
  const byRole = Object.fromEntries(grants.rows.map((row) => [row.grantee, row.privileges]));
  assert.equal(byRole.anon, undefined);
  assert.equal(byRole.authenticated, 'SELECT');
  assert.match(byRole.service_role, /INSERT/);
  assert.match(byRole.service_role, /UPDATE/);
});

test('real PostgreSQL: invalid config is rejected before persistence', async () => {
  await assert.rejects(
    repo.saveDraft(ADMIN, { ...LOGIN_BRANDING_DEFAULTS, heading: '' }),
    /LOGIN_BRANDING_INVALID/,
  );
  const state = await repo.getAdminState();
  assert.equal(state.draft.heading, 'Admin Preview Heading');
});
