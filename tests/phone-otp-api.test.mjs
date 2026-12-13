import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

/**
 * End-to-end API coverage for the local development mobile-OTP flow.
 *
 * The local route is the only way to exercise the phone login screen without
 * an SMS provider. It must stay loopback/dev-only, reject proxy-forwarded
 * requests, rate-limit, and issue a session that /api/auth/me accepts.
 */

let child;
let baseUrl;
let tempDir;

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}

async function postJson(url, body, headers = {}) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json().catch(() => ({})) };
}

before(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bos-phone-otp-'));
  const port = await freePort();
  baseUrl = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'server.ts'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      BOS_LOCAL_DEV_AUTH: '1',
      BOS_LISTINGS_DATABASE_URL: '',
      BOS_PG_URL: '',
      BOS_SERVER_HMAC_SECRET: 'phone-otp-api-test-secret-0123456789abcdef',
      BOS_TEST_AUTHORITATIVE_STORE_PATH: path.join(tempDir, 'store.json'),
      VITE_SUPABASE_URL: '',
      VITE_SUPABASE_PROJECT_ID: '',
      VITE_SUPABASE_PUBLISHABLE_KEY: '',
      VITE_SUPABASE_ANON_KEY: '',
      DISABLE_HMR: 'true',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`phone OTP server did not start: ${output}`)), 25_000);
    const onData = (chunk) => {
      output += String(chunk);
      if (output.includes('Full-Stack Server running')) {
        clearTimeout(timeout);
        resolve();
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.once('exit', (code) => {
      clearTimeout(timeout);
      reject(new Error(`phone OTP server exited (${code}): ${output}`));
    });
  });
});

after(async () => {
  if (child && child.exitCode === null) {
    child.kill('SIGTERM');
    await new Promise((resolve) => child.once('exit', resolve));
  }
  if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
});

test('rejects an invalid phone number', async () => {
  const result = await postJson(`${baseUrl}/api/auth/phone/local/request`, { phone: '12345' });
  assert.equal(result.status, 400);
  assert.equal(result.body.error, 'INVALID_PHONE_NUMBER');
});

test('returns a development OTP and verifies it into a valid session', async () => {
  const requested = await postJson(`${baseUrl}/api/auth/phone/local/request`, { phone: '9966191813' });
  assert.equal(requested.status, 200);
  assert.equal(requested.body.ok, true);
  assert.match(String(requested.body.devCode), /^\d{6}$/);
  assert.match(String(requested.body.phone), /^\+\d{2} \*{6}\d{4}$/);

  const wrong = await postJson(`${baseUrl}/api/auth/phone/local/verify`, { phone: '9966191813', code: '000000' });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.body.error, 'PHONE_OTP_INVALID');

  const verified = await postJson(`${baseUrl}/api/auth/phone/local/verify`, {
    phone: '+919966191813',
    code: requested.body.devCode,
  });
  assert.ok([200, 201].includes(verified.status), JSON.stringify(verified.body));
  assert.equal(verified.body.ok, true);
  assert.equal(verified.body.authProvider, 'phone');
  assert.equal(verified.body.user.phone, '+919966191813');
  assert.match(String(verified.body.sessionToken), /^[A-Za-z0-9_-]+\.[a-f0-9]{64}$/i);

  const me = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${verified.body.sessionToken}` },
  });
  const meBody = await me.json();
  assert.equal(me.status, 200, JSON.stringify(meBody));
  assert.equal(meBody.ok, true);
  assert.equal(meBody.authProvider, 'phone');
  assert.equal(meBody.user.phone, '+919966191813');
  assert.equal(meBody.claims.authProvider, 'phone');
});

test('completes the profile only with a verified phone session and consent', async () => {
  const requested = await postJson(`${baseUrl}/api/auth/phone/local/request`, { phone: '9876543210' });
  const verified = await postJson(`${baseUrl}/api/auth/phone/local/verify`, {
    phone: '9876543210',
    code: requested.body.devCode,
  });
  const token = verified.body.sessionToken;
  assert.match(String(token), /\./);

  const noConsent = await fetch(`${baseUrl}/api/auth/phone/profile`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ fullName: 'Babu', termsAccepted: false }),
  });
  assert.equal(noConsent.status, 400);
  assert.equal((await noConsent.json()).error, 'TERMS_REQUIRED');

  const saved = await fetch(`${baseUrl}/api/auth/phone/profile`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ fullName: 'Babu', email: 'babu@example.com', termsAccepted: true }),
  });
  const savedBody = await saved.json();
  assert.equal(saved.status, 200, JSON.stringify(savedBody));
  assert.equal(savedBody.user.name, 'Babu');
  assert.equal(savedBody.user.email, 'babu@example.com');
  assert.ok(savedBody.sessionToken);

  const anonymous = await fetch(`${baseUrl}/api/auth/phone/profile`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fullName: 'Babu', termsAccepted: true }),
  });
  assert.equal(anonymous.status, 401);
});

test('enforces the resend cooldown', async () => {
  const first = await postJson(`${baseUrl}/api/auth/phone/local/request`, { phone: '9123456789' });
  assert.equal(first.status, 200);
  const second = await postJson(`${baseUrl}/api/auth/phone/local/request`, { phone: '9123456789' });
  assert.equal(second.status, 429);
  assert.equal(second.body.error, 'PHONE_OTP_COOLDOWN');
});

test('hides the local OTP route from proxy-forwarded requests', async () => {
  const result = await postJson(`${baseUrl}/api/auth/phone/local/request`, { phone: '9988776655' }, {
    'x-forwarded-for': '203.0.113.9',
  });
  assert.equal(result.status, 404);
  assert.equal(result.body.error, 'NOT_FOUND');
});
