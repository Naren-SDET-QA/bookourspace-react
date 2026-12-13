import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decideLocalDevSession, hasForwardedHeaders, isLoopbackAddress } from '../src/server/localDevSessionPolicy.ts';

const loopback = { isLoopback: true };
const base = {
  nodeEnv: 'development',
  devAuthOptIn: '1',
  allowRoleLogin: '1',
  configuredPassword: '',
  suppliedUsername: '',
  suppliedPassword: '',
  ...loopback,
};

test('local sign-in is unavailable outside development/test and without an explicit opt-in', () => {
  for (const nodeEnv of ['production', 'staging', 'prod', '', undefined]) {
    assert.deepEqual(decideLocalDevSession({ ...base, nodeEnv }), {
      allowed: false, status: 404, error: 'NOT_FOUND',
    }, String(nodeEnv));
  }
  assert.deepEqual(decideLocalDevSession({ ...base, devAuthOptIn: '' }), {
    allowed: false, status: 404, error: 'NOT_FOUND',
  });
  // A local launcher may set NODE_ENV case-insensitively; both local modes work.
  for (const nodeEnv of ['development', 'test', 'Development']) {
    assert.deepEqual(decideLocalDevSession({ ...base, nodeEnv }), { allowed: true }, nodeEnv);
  }
});

test('only a loopback request may use the local sign-in', () => {
  assert.deepEqual(decideLocalDevSession({ ...base, isLoopback: false }), {
    allowed: false, status: 403, error: 'LOCAL_DEV_LOOPBACK_ONLY',
  });
  for (const address of ['127.0.0.1', '::1', '::ffff:127.0.0.1']) {
    assert.equal(isLoopbackAddress(address), true, address);
  }
  for (const address of ['10.0.0.5', '192.168.1.20', '203.0.113.9', '', undefined]) {
    assert.equal(isLoopbackAddress(address), false, String(address));
  }
});

test('a configured password is required for a username login', () => {
  const configured = { ...base, configuredPassword: 'correct horse battery staple' };
  assert.deepEqual(decideLocalDevSession({
    ...configured, suppliedUsername: 'superadmin', suppliedPassword: '',
  }), {
    allowed: false, status: 401, error: 'INVALID_CREDENTIALS',
  });
  assert.deepEqual(decideLocalDevSession({
    ...configured, suppliedUsername: 'superadmin', suppliedPassword: 'wrong password',
  }), {
    allowed: false, status: 401, error: 'INVALID_CREDENTIALS',
  });
  assert.deepEqual(decideLocalDevSession({
    ...configured,
    suppliedUsername: 'superadmin',
    suppliedPassword: 'correct horse battery staple',
  }), { allowed: true });
});

test('the passwordless role opt-in is independent of the username password', () => {
  const configured = { ...base, configuredPassword: 'correct horse battery staple' };
  // The local launcher opts into demo role buttons explicitly.
  assert.deepEqual(decideLocalDevSession({ ...configured, allowRoleLogin: '1' }), { allowed: true });
  // Without the opt-in, an unauthenticated role selection is refused even
  // though a password exists.
  assert.deepEqual(decideLocalDevSession({ ...configured, allowRoleLogin: '' }), {
    allowed: false, status: 401, error: 'INVALID_CREDENTIALS',
  });
  assert.deepEqual(decideLocalDevSession({
    ...configured, allowRoleLogin: '', suppliedPassword: 'correct horse battery staple',
  }), { allowed: true });
});

test('a username login without a configured password fails closed', () => {
  assert.deepEqual(decideLocalDevSession({ ...base, suppliedUsername: 'superadmin' }), {
    allowed: false, status: 503, error: 'LOCAL_DEV_PASSWORD_NOT_CONFIGURED',
  });
});

test('credential-free role selection requires its own opt-in', () => {
  assert.deepEqual(decideLocalDevSession({ ...base, allowRoleLogin: '' }), {
    allowed: false, status: 401, error: 'LOCAL_DEV_CREDENTIALS_REQUIRED',
  });
  assert.deepEqual(decideLocalDevSession(base), { allowed: true });
});


test('a proxied request cannot use local sign-in, even on loopback', () => {
  assert.deepEqual(
    decideLocalDevSession({ ...base, hasForwardedHeaders: true }),
    { allowed: false, status: 403, error: 'LOCAL_DEV_PROXY_NOT_ALLOWED' },
  );
  assert.equal(hasForwardedHeaders({ 'x-forwarded-for': '203.0.113.9' }), true);
  assert.equal(hasForwardedHeaders({ forwarded: 'for=203.0.113.9;proto=https' }), true);
  assert.equal(hasForwardedHeaders({ 'x-real-ip': '203.0.113.9' }), true);
  assert.equal(hasForwardedHeaders({ 'cf-connecting-ip': '203.0.113.9' }), true);
  assert.equal(hasForwardedHeaders({ 'x-forwarded-for': ['203.0.113.9'] }), true);
  assert.equal(hasForwardedHeaders({}), false);
  assert.equal(hasForwardedHeaders({ 'x-forwarded-for': '' }), false);
  assert.equal(hasForwardedHeaders(undefined), false);
});
