import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import express from 'express';
import { registerStayPayments } from '../src/server/stayPayments.ts';

/**
 * UPI exposure rules for stays.
 *
 * A direct merchant-VPA `upi://` link has no PSP object behind it, so a guest
 * who pays it can never be settled or refunded. It may only be offered by the
 * local sandbox, never by a production configuration that merely has QR
 * enabled.
 */

const UNAVAILABLE_DSN = 'postgresql://postgres@127.0.0.1:1/postgres?sslmode=require';
const ACTOR = {
  supabaseUserId: 'c0c0c0c0-1111-4111-8111-000000000001',
  role: 'customer',
  email: 'guest@bookourspace.test',
  authProvider: 'google',
};

let server;
let baseUrl;

function mount(env) {
  const app = express();
  app.use(express.json());
  registerStayPayments(app, {
    verifySession: () => ACTOR,
    env: {
      NODE_ENV: 'test',
      BOS_LISTINGS_DATABASE_URL: UNAVAILABLE_DSN,
      BOS_UPI_MERCHANT_VPA: 'merchant@okaxis',
      BOS_UPI_MERCHANT_NAME: 'BookOurSpace',
      ...env,
    },
  });
  return new Promise((resolve) => {
    const instance = createServer(app);
    instance.listen(0, '127.0.0.1', () => {
      server = instance;
      baseUrl = `http://127.0.0.1:${instance.address().port}`;
      resolve();
    });
  });
}

async function close() {
  if (!server) return;
  await new Promise((resolve) => server.close(resolve));
  server = undefined;
}

after(close);

test('a QR opt-in without a ready PSP does not expose UPI or the merchant VPA', async () => {
  await close();
  await mount({ BOS_UPI_QR_ENABLED: '1' });
  const capabilities = await (await fetch(`${baseUrl}/api/payments/capabilities`)).json();
  assert.equal(capabilities.upi, false, 'verified UPI needs a reconcilable PSP');
  assert.equal(capabilities.upiQr, false);
  assert.equal(capabilities.upiViaCheckout, false);
  assert.equal(capabilities.merchantVpa, null, 'the merchant VPA must not be published in production');

  const checkout = await fetch(`${baseUrl}/api/stays/checkout`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      listingId: 'listing-1',
      roomTypeId: 'a1a1a1a1-1111-4111-8111-000000000001',
      checkIn: '2099-01-01',
      checkOut: '2099-01-03',
      paymentMode: 'upi',
      idempotencyKey: 'stay-test-key-0001',
      guestEmail: 'guest@bookourspace.test',
      guestName: 'Guest',
      guestPhone: '9999999999',
    }),
  });
  const body = await checkout.json();
  assert.equal(checkout.status, 503);
  assert.equal(body.error, 'PAYMENT_PROVIDER_NOT_CONFIGURED');
});

test('the local sandbox may expose the demo VPA, and only the local sandbox', async () => {
  await close();
  await mount({
    BOS_PAYMENT_SANDBOX: '1',
    BOS_PAYMENT_SANDBOX_SECRET: 'local-sandbox-secret-value',
  });
  const capabilities = await (await fetch(`${baseUrl}/api/payments/capabilities`)).json();
  assert.equal(capabilities.sandbox, true);
  // Payment sandbox and the narrower UPI demo QR are separate opt-ins.
  assert.equal(capabilities.upiSandbox, false);
  assert.equal(capabilities.upi, true);
  assert.equal(capabilities.merchantVpa, 'merchant@okaxis');
});

test('a production runtime cannot enable the local sandbox', async () => {
  await close();
  await mount({
    NODE_ENV: 'production',
    BOS_PAYMENT_SANDBOX: '1',
    BOS_PAYMENT_SANDBOX_SECRET: 'local-sandbox-secret-value',
    BOS_UPI_QR_ENABLED: '1',
    BOS_SERVER_HMAC_SECRET: 'a'.repeat(64),
    // A production process cannot use a loopback database; opt in only for
    // this route-level test and never for a real deployment.
    BOS_POSTGRES_LOCAL_TEST_MODE: 'true',
  });
  const capabilities = await (await fetch(`${baseUrl}/api/payments/capabilities`)).json();
  assert.equal(capabilities.sandbox, false);
  assert.equal(capabilities.upiSandbox, false);
  assert.equal(capabilities.upi, false);
  assert.equal(capabilities.merchantVpa, null);
});
