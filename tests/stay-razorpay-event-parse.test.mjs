import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseStayRazorpayEvent } from '../src/server/stayRazorpay.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('capture events are keyed by the provider payment id', () => {
  const parsed = parseStayRazorpayEvent({
    event: 'payment.captured',
    payload: { payment: { entity: { id: 'pay_1', order_id: 'order_1', amount: 50000 } } },
  });
  assert.equal(parsed.eventType, 'payment.captured');
  assert.equal(parsed.orderId, 'order_1');
  assert.equal(parsed.paymentId, 'pay_1');
  assert.equal(parsed.amountPaise, 50000);
  assert.equal(parsed.eventReference, 'pay_1');
});

test('failed events are keyed by the provider payment id', () => {
  const parsed = parseStayRazorpayEvent({
    event: 'payment.failed',
    payload: { payment: { entity: { id: 'pay_2', order_id: 'order_2', amount: 100 } } },
  });
  assert.equal(parsed.eventType, 'payment.failed');
  assert.equal(parsed.eventReference, 'pay_2');
});

test('refund events are keyed by the unique refund id, not the shared payment id', () => {
  const first = parseStayRazorpayEvent({
    event: 'refund.processed',
    payload: {
      payment: { entity: { id: 'pay_1', order_id: 'order_1' } },
      refund: { entity: { id: 'rfnd_1', payment_id: 'pay_1', amount: 20000 } },
    },
  });
  const second = parseStayRazorpayEvent({
    event: 'refund.processed',
    payload: {
      payment: { entity: { id: 'pay_1', order_id: 'order_1' } },
      refund: { entity: { id: 'rfnd_2', payment_id: 'pay_1', amount: 30000 } },
    },
  });
  assert.equal(first.eventType, 'refund.succeeded');
  assert.equal(first.paymentId, 'pay_1');
  assert.equal(first.eventReference, 'rfnd_1');
  assert.equal(second.eventReference, 'rfnd_2');
  assert.notEqual(
    `razorpay:stay:${first.event}:${first.eventReference}`,
    `razorpay:stay:${second.event}:${second.eventReference}`,
    'two refunds for the same payment must not share an event id',
  );
});

test('unsupported events are ignored without inventing settlement data', () => {
  const parsed = parseStayRazorpayEvent({ event: 'payment.authorized' });
  assert.deepEqual(parsed, { ignored: true, event: 'payment.authorized' });
});

test('the webhook keys event identity from eventReference', () => {
  const source = readFileSync(path.join(ROOT, 'src/server/stayPayments.ts'), 'utf8');
  assert.match(source, /parsed\.eventReference \|\| parsed\.paymentId/);
  assert.doesNotMatch(source, /razorpay:stay:\$\{parsed\.event\}:\$\{parsed\.paymentId\}/);
});
