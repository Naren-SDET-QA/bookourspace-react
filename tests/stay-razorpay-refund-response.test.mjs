import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  StayRazorpayError,
  parseStayRazorpayEvent,
  readStayRazorpayRefundResult,
  refundStayRazorpayPayment,
  stayRefundSettlementEventId,
} from '../src/server/stayRazorpay.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXPECTED = { paymentId: 'pay_1', amountPaise: 50000 };
const PAYLOAD = {
  id: 'rfnd_1',
  payment_id: 'pay_1',
  amount: 50000,
  currency: 'INR',
  status: 'processed',
};

test('a processed refund for the expected payment and amount is accepted', () => {
  assert.deepEqual(readStayRazorpayRefundResult(PAYLOAD, EXPECTED), {
    refundId: 'rfnd_1',
    status: 'processed',
    amountPaise: 50000,
    currency: 'INR',
  });
});

test('a pending refund is returned as pending rather than treated as settled', () => {
  const result = readStayRazorpayRefundResult({ ...PAYLOAD, status: 'pending' }, EXPECTED);
  assert.equal(result.status, 'pending');
});

test('provider response must match the persisted payment, amount and currency', () => {
  const cases = [
    [{ ...PAYLOAD, payment_id: 'pay_other' }, 'REFUND_PAYMENT_MISMATCH'],
    [{ ...PAYLOAD, amount: 49999 }, 'REFUND_AMOUNT_MISMATCH'],
    [{ ...PAYLOAD, currency: 'USD' }, 'REFUND_CURRENCY_MISMATCH'],
    [{ ...PAYLOAD, id: '' }, 'RAZORPAY_REFUND_FAILED'],
    [{ ...PAYLOAD, status: 'failed' }, 'REFUND_NOT_ACCEPTED'],
    [{ ...PAYLOAD, status: 'created' }, 'REFUND_NOT_ACCEPTED'],
    [{ ...PAYLOAD, amount: '50000.5' }, 'REFUND_AMOUNT_MISMATCH'],
  ];
  for (const [payload, code] of cases) {
    assert.throws(
      () => readStayRazorpayRefundResult(payload, EXPECTED),
      (error) => error instanceof StayRazorpayError && error.code === code,
      `${JSON.stringify(payload)} should be refused with ${code}`,
    );
  }
});

test('sandbox refunds report processed with the requested amount', async () => {
  const result = await refundStayRazorpayPayment(
    { BOS_PAYMENT_SANDBOX: '1', BOS_PAYMENT_SANDBOX_SECRET: 'sandbox-secret-16', NODE_ENV: 'test' },
    'pay_sandbox_1',
    50000,
  );
  assert.equal(result.status, 'processed');
  assert.equal(result.amountPaise, 50000);
  assert.equal(result.currency, 'INR');
  assert.equal(result.sandbox, true);
});

test('the refund route does not settle a pending provider refund', () => {
  const source = readFileSync(path.join(ROOT, 'src/server/stayPayments.ts'), 'utf8');
  const pendingAt = source.indexOf("if (refund.status === 'pending')");
  const settleAt = source.indexOf('const result = await applyStayProviderEvent({', pendingAt);
  assert.ok(pendingAt > 0, 'pending refunds must be handled explicitly');
  assert.ok(settleAt > pendingAt, 'pending refunds must return before settlement');
  assert.match(source, /pending_provider_refund/);
});

test('live refund requests carry a stable per-intent idempotency key', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), headers: options?.headers || {}, body: options?.body });
    return new Response(JSON.stringify(PAYLOAD), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  try {
    const result = await refundStayRazorpayPayment(
      { RAZORPAY_KEY_ID: 'rzp_live_x', RAZORPAY_KEY_SECRET: 'secret', NODE_ENV: 'production' },
      'pay_1',
      50000,
      'stay-refund:intent_1',
    );
    assert.equal(result.status, 'processed');
    assert.equal(result.refundId, 'rfnd_1');
    assert.equal(calls.length, 1);
    assert.match(calls[0].url, /\/payments\/pay_1\/refund$/);
    assert.equal(calls[0].headers['X-Razorpay-Idempotency-Key'], 'stay-refund:intent_1');
    assert.deepEqual(JSON.parse(calls[0].body), { amount: 50000 });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('the admin refund route uses a per-intent provider idempotency key', () => {
  const source = readFileSync(path.join(ROOT, 'src/server/stayPayments.ts'), 'utf8');
  assert.match(source, /`stay-refund:\$\{intentId\}`/);
});

test('admin settlement and the refund webhook share one canonical event id', () => {
  const refund = parseStayRazorpayEvent({
    event: 'refund.processed',
    payload: {
      payment: { entity: { id: 'pay_1', order_id: 'order_1' } },
      refund: { entity: { id: 'rfnd_1', payment_id: 'pay_1', amount: 50000 } },
    },
  });
  assert.equal('ignored' in refund, false);
  const webhookEventId = `razorpay:stay:${refund.event}:${refund.eventReference}`;
  assert.equal(webhookEventId, stayRefundSettlementEventId('rfnd_1'));
  assert.equal(webhookEventId, 'razorpay:stay:refund.processed:rfnd_1');
});

test('the admin refund route settles under the canonical webhook event id', () => {
  const source = readFileSync(path.join(ROOT, 'src/server/stayPayments.ts'), 'utf8');
  assert.match(source, /eventId: stayRefundSettlementEventId\(refund\.refundId\)/);
  assert.doesNotMatch(source, /eventId: `razorpay:stay:refund:\$\{refund\.refundId\}`/);
});
