import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { Buffer } from 'node:buffer';
import { after, before, test } from 'node:test';
import pg from 'pg';

const { Pool } = pg;
const connectionString = process.env.BOS_LISTINGS_DATABASE_URL;
const databaseAvailable = Boolean(connectionString);
const dbTest = databaseAvailable ? test : test.skip;
const HMAC_SECRET = 'bos-local-dev-session-test-secret';

const IDS = {
  customer: 'aaaaaaaa-1111-4111-8111-000000000001',
  provider: 'aaaaaaaa-1111-4111-8111-000000000002',
  admin: 'aaaaaaaa-1111-4111-8111-000000000003',
  superAdmin: 'aaaaaaaa-1111-4111-8111-000000000004',
};

let pool;
let child;
let baseUrl;

function decodeClaims(token) {
  const payload = String(token || '').split('.')[0];
  return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
}

async function freePort() {
  const listener = net.createServer();
  await new Promise((resolve, reject) => listener.once('error', reject).listen(0, '127.0.0.1', resolve));
  const { port } = listener.address();
  await new Promise((resolve) => listener.close(resolve));
  return port;
}

async function signIn(role, extra = {}) {
  return fetch(`${baseUrl}/api/auth/local-dev/session`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ role, ...extra }),
  });
}

before(async () => {
  if (!databaseAvailable) return;
  pool = new Pool({ connectionString });
  const rows = [
    [IDS.customer, 'local.customer@bookourspace.test', 'Local Customer', 'customer', false],
    [IDS.provider, 'local.owner@bookourspace.test', 'Local Owner', 'provider', false],
    [IDS.admin, 'local.admin@bookourspace.test', 'Local Admin', 'admin', false],
    [IDS.superAdmin, 'local.superadmin@bookourspace.test', 'Local Super Admin', 'admin', true],
  ];
  for (const [id, email, name, role, isSuper] of rows) {
    await pool.query(
      `insert into auth.users (id, email, raw_user_meta_data)
       values ($1, $2, jsonb_build_object('full_name', $3::text))
       on conflict (id) do nothing`,
      [id, email, name],
    );
    await pool.query(
      `insert into public.profiles (id, role, account_status, full_name, email, verified, is_super_admin)
       values ($1, $2, 'active', $3, $4, true, $5)
       on conflict (id) do update set
         role = excluded.role,
         account_status = 'active',
         full_name = excluded.full_name,
         email = excluded.email,
         verified = true,
         is_super_admin = excluded.is_super_admin`,
      [id, role, name, email, isSuper],
    );
  }

  const port = await freePort();
  baseUrl = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'server.ts'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      BOS_SERVER_HMAC_SECRET: HMAC_SECRET,
      BOS_LISTINGS_DATABASE_URL: connectionString,
      BOS_LOCAL_DEV_AUTH: '1',
      BOS_LOCAL_DEV_ALLOW_ROLE_LOGIN: '1',
      VITE_SUPABASE_URL: 'http://127.0.0.1:1',
      VITE_SUPABASE_PROJECT_ID: 'local',
      VITE_SUPABASE_DEVELOPMENT_PROJECT_ID: 'local',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'your-supabase-publishable-or-anon-key',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const deadline = Date.now() + 25_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`local-dev test server exited (${child.exitCode})`);
    try {
      const response = await fetch(`${baseUrl}/api/auth/me`);
      if (response.status === 401) return;
    } catch { /* wait */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('local-dev test server did not become ready');
});

after(async () => {
  if (child && child.exitCode === null) {
    child.kill('SIGTERM');
    await new Promise((resolve) => child.once('exit', resolve));
  }
  await pool?.end();
});

dbTest('local-dev Customer, Owner, Admin and Super Admin sessions stay role-bound', async () => {
  const customer = await signIn('customer', { email: 'local.customer@bookourspace.test' });
  assert.equal(customer.status, 200);
  const customerBody = await customer.json();
  assert.equal(customerBody.role, 'customer');
  assert.equal(decodeClaims(customerBody.sessionToken).role, 'customer');
  assert.equal(decodeClaims(customerBody.sessionToken).userId, IDS.customer);
  assert.equal(decodeClaims(customerBody.sessionToken).scope, undefined);

  const owner = await signIn('provider', { email: 'local.owner@bookourspace.test' });
  assert.equal(owner.status, 200);
  const ownerBody = await owner.json();
  assert.equal(ownerBody.role, 'provider');
  assert.equal(decodeClaims(ownerBody.sessionToken).userId, IDS.provider);

  const admin = await signIn('admin', { email: 'local.admin@bookourspace.test' });
  assert.equal(admin.status, 200);
  const adminBody = await admin.json();
  assert.equal(adminBody.role, 'admin');
  assert.equal(adminBody.scope, undefined);
  assert.equal(decodeClaims(adminBody.sessionToken).userId, IDS.admin);
  assert.equal(decodeClaims(adminBody.sessionToken).scope, undefined);

  const superAdmin = await signIn('super_admin', { email: 'local.superadmin@bookourspace.test' });
  assert.equal(superAdmin.status, 200);
  const superBody = await superAdmin.json();
  assert.equal(superBody.role, 'admin');
  assert.equal(superBody.scope, 'super_admin');
  const superClaims = decodeClaims(superBody.sessionToken);
  assert.equal(superClaims.userId, IDS.superAdmin);
  assert.equal(superClaims.scope, 'super_admin');
});

dbTest('local-dev Super Admin overview is allowed only for the scoped Super Admin session', async () => {
  const customerJson = await (await signIn('customer', { email: 'local.customer@bookourspace.test' })).json();
  const adminJson = await (await signIn('admin', { email: 'local.admin@bookourspace.test' })).json();
  const superJson = await (await signIn('super_admin', { email: 'local.superadmin@bookourspace.test' })).json();

  const customerOverview = await fetch(`${baseUrl}/api/super-admin/overview`, {
    headers: { authorization: `Bearer ${customerJson.sessionToken}` },
  });
  assert.equal(customerOverview.status, 403);

  const adminOverview = await fetch(`${baseUrl}/api/super-admin/overview`, {
    headers: { authorization: `Bearer ${adminJson.sessionToken}` },
  });
  assert.equal(adminOverview.status, 403);

  const superOverview = await fetch(`${baseUrl}/api/super-admin/overview`, {
    headers: { authorization: `Bearer ${superJson.sessionToken}` },
  });
  assert.equal(superOverview.status, 200);
  assert.equal((await superOverview.json()).ok, true);
});

dbTest('requesting Super Admin with a customer email cannot escalate', async () => {
  const response = await signIn('super_admin', { email: 'local.customer@bookourspace.test' });
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error, 'LOCAL_DEMO_USER_NOT_FOUND');
});
