import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateProviders, summarize } from '../scripts/provider-config-preflight.mjs';

const byProvider = (env) => Object.fromEntries(evaluateProviders(env).map((r) => [r.provider, r]));
const LIVE = 'rzp_live_ABC123';
const TEST_KEY = 'rzp_test_ABC123';

test('an unconfigured environment reports every provider as NOT_CONFIGURED', () => {
  const result = byProvider({});
  for (const provider of ['razorpay', 'google-oauth', 'google-maps']) {
    assert.equal(result[provider].status, 'NOT_CONFIGURED', provider);
  }
  assert.equal(result['transactional-email'].status, 'PASS', 'email defaults to disabled');
});

test('a complete live Razorpay configuration passes in production', () => {
  const { razorpay } = byProvider({
    NODE_ENV: 'production',
    RAZORPAY_KEY_ID: LIVE,
    RAZORPAY_KEY_SECRET: 'secret-value',
    RAZORPAY_WEBHOOK_SECRET: 'webhook-value',
  });
  assert.equal(razorpay.status, 'PASS');
  assert.deepEqual(razorpay.reasons, []);
});

test('test keys are refused in production and live keys outside production', () => {
  const prod = byProvider({
    NODE_ENV: 'production',
    RAZORPAY_KEY_ID: TEST_KEY,
    RAZORPAY_KEY_SECRET: 'x',
    RAZORPAY_WEBHOOK_SECRET: 'y',
  }).razorpay;
  assert.equal(prod.status, 'FAIL');
  assert.ok(prod.reasons.some((reason) => /test key cannot/.test(reason)));

  const dev = byProvider({
    NODE_ENV: 'development',
    RAZORPAY_KEY_ID: LIVE,
    RAZORPAY_KEY_SECRET: 'x',
    RAZORPAY_WEBHOOK_SECRET: 'y',
  }).razorpay;
  assert.equal(dev.status, 'FAIL');
  assert.ok(dev.reasons.some((reason) => /live key/.test(reason)));
});

test('a partial Razorpay configuration fails with named, value-free reasons', () => {
  const { razorpay } = byProvider({ RAZORPAY_KEY_ID: LIVE });
  assert.equal(razorpay.status, 'FAIL');
  assert.match(razorpay.reasons.join(' '), /RAZORPAY_KEY_SECRET/);
  assert.match(razorpay.reasons.join(' '), /RAZORPAY_WEBHOOK_SECRET/);
});

test('OAuth client ids must be well formed and consistent', () => {
  const good = {
    GOOGLE_CLIENT_ID: 'abc.apps.googleusercontent.com',
    VITE_GOOGLE_CLIENT_ID: 'abc.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'secret',
  };
  assert.equal(byProvider(good)['google-oauth'].status, 'PASS');

  const mismatch = byProvider({ ...good, VITE_GOOGLE_CLIENT_ID: 'other.apps.googleusercontent.com' })['google-oauth'];
  assert.equal(mismatch.status, 'FAIL');
  assert.ok(mismatch.reasons.some((reason) => /differs/.test(reason)));

  const malformed = byProvider({ ...good, GOOGLE_CLIENT_ID: 'not-a-client-id' })['google-oauth'];
  assert.equal(malformed.status, 'FAIL');
});

test('Maps requires both a key and explicit terms readiness', () => {
  const withoutTerms = byProvider({ GOOGLE_MAPS_PLACES_API_KEY: 'key' })['google-maps'];
  assert.equal(withoutTerms.status, 'BLOCKED');
  assert.ok(withoutTerms.reasons.some((reason) => /TERMS_READY/.test(reason)));

  const ready = byProvider({
    GOOGLE_MAPS_PLACES_API_KEY: 'key',
    BOS_GOOGLE_MAPS_TERMS_READY: 'true',
  })['google-maps'];
  assert.equal(ready.status, 'PASS');
});

test('email provider must be a known value and resend needs a key', () => {
  assert.equal(byProvider({ BOS_TRANSACTIONAL_EMAIL_PROVIDER: 'none' })['transactional-email'].status, 'PASS');
  assert.equal(byProvider({ BOS_TRANSACTIONAL_EMAIL_PROVIDER: 'resend' })['transactional-email'].status, 'FAIL');
  assert.equal(
    byProvider({ BOS_TRANSACTIONAL_EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 'key' })['transactional-email'].status,
    'PASS',
  );
  assert.equal(byProvider({ BOS_TRANSACTIONAL_EMAIL_PROVIDER: 'smtp' })['transactional-email'].status, 'FAIL');
});

test('reported evidence never contains a configured secret value', () => {
  const env = {
    NODE_ENV: 'production',
    RAZORPAY_KEY_ID: LIVE,
    RAZORPAY_KEY_SECRET: 'super-secret-razorpay',
    RAZORPAY_WEBHOOK_SECRET: 'super-secret-webhook',
    GOOGLE_CLIENT_SECRET: 'super-secret-google',
    RESEND_API_KEY: 'super-secret-resend',
  };
  const serialized = JSON.stringify(evaluateProviders(env));
  for (const secret of ['super-secret-razorpay', 'super-secret-webhook', 'super-secret-google', 'super-secret-resend']) {
    assert.equal(serialized.includes(secret), false, 'preflight output must never include a secret value');
  }
});

test('the summary counts every status', () => {
  const counts = summarize([
    { status: 'PASS' }, { status: 'PASS' }, { status: 'FAIL' }, { status: 'BLOCKED' }, { status: 'NOT_CONFIGURED' },
  ]);
  assert.deepEqual(counts, { PASS: 2, FAIL: 1, BLOCKED: 1, NOT_CONFIGURED: 1 });
});
