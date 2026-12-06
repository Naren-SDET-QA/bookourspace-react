import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pgRazorpayReady } from '../src/server/pgPaymentsApi.ts';

test('PG live Razorpay orders require a webhook secret', () => {
  assert.equal(pgRazorpayReady({
    RAZORPAY_KEY_ID: 'rzp_live_x',
    RAZORPAY_KEY_SECRET: 'secret',
    RAZORPAY_WEBHOOK_SECRET: 'webhook-secret-16',
    NODE_ENV: 'production',
  }), true);
  assert.equal(pgRazorpayReady({
    RAZORPAY_KEY_ID: 'rzp_live_x',
    RAZORPAY_KEY_SECRET: 'secret',
    NODE_ENV: 'production',
  }), false);
  // A test key is not a production credential (provider preflight agrees).
  assert.equal(pgRazorpayReady({
    RAZORPAY_KEY_ID: 'rzp_test_example',
    RAZORPAY_KEY_SECRET: 'secret',
    NODE_ENV: 'production',
  }), false);
  assert.equal(pgRazorpayReady({
    RAZORPAY_KEY_ID: 'rzp_test_example',
    RAZORPAY_KEY_SECRET: 'secret',
    NODE_ENV: 'test',
  }), true);
  assert.equal(pgRazorpayReady({
    BOS_PAYMENT_SANDBOX: '1',
    BOS_PAYMENT_SANDBOX_SECRET: 'sandbox-secret-16',
    RAZORPAY_KEY_ID: 'rzp_live_x',
    RAZORPAY_KEY_SECRET: 'secret',
    NODE_ENV: 'test',
  }), true);
});
