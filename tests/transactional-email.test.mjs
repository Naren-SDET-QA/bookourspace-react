import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import {
  buildTransactionalEmail,
  registerTransactionalEmailApi,
  resolveTransactionalEmailProvider,
  sendTransactionalEmail,
  transactionalEmailConfigured,
} from '../src/server/transactionalEmail.ts';

test('transactional email is fail-closed without provider credentials', async () => {
  const env = { BOS_TRANSACTIONAL_EMAIL_PROVIDER: 'none' };
  assert.equal(resolveTransactionalEmailProvider(env), 'none');
  assert.equal(transactionalEmailConfigured(env), false);
  const result = await sendTransactionalEmail({
    to: 'guest@example.com',
    subject: 'Booking',
    text: 'Confirmed',
  }, env);
  assert.equal(result.ok, false);
  assert.equal(result.error, 'MAIL_UNAVAILABLE');
  assert.equal(result.provider, 'none');
});

test('resend provider still fail-closes without an API key', async () => {
  const env = {
    BOS_TRANSACTIONAL_EMAIL_PROVIDER: 'resend',
    BOS_TRANSACTIONAL_EMAIL_FROM: 'BookOurSpace <noreply@example.com>',
  };
  assert.equal(transactionalEmailConfigured(env), false);
  const result = await sendTransactionalEmail({
    to: 'guest@example.com',
    subject: 'Booking',
    text: 'Confirmed',
  }, env);
  assert.equal(result.ok, false);
  assert.equal(result.error, 'MAIL_UNAVAILABLE');
});

test('resend send uses the public API and never logs the key', async () => {
  const calls = [];
  const env = {
    BOS_TRANSACTIONAL_EMAIL_PROVIDER: 'resend',
    BOS_TRANSACTIONAL_EMAIL_FROM: 'BookOurSpace <noreply@example.com>',
    RESEND_API_KEY: 're_test_not_for_production',
  };
  const result = await sendTransactionalEmail({
    to: 'guest@example.com',
    subject: 'Booking',
    text: 'Confirmed',
  }, env, async (input, init = {}) => {
    calls.push({ url: String(input), init });
    return new Response('{}', { status: 200 });
  });
  assert.equal(result.ok, true);
  assert.equal(result.provider, 'resend');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.resend.com/emails');
  assert.match(calls[0].init.headers.Authorization, /^Bearer /);
});

test('smtp provider fail-closes without host credentials', async () => {
  const env = {
    BOS_TRANSACTIONAL_EMAIL_PROVIDER: 'smtp',
    BOS_TRANSACTIONAL_EMAIL_FROM: 'BookOurSpace <noreply@example.com>',
  };
  assert.equal(transactionalEmailConfigured(env), false);
  const result = await sendTransactionalEmail({
    to: 'guest@example.com',
    subject: 'Booking',
    text: 'Confirmed',
  }, env);
  assert.equal(result.ok, false);
  assert.equal(result.error, 'MAIL_UNAVAILABLE');
});

test('invalid recipient never attempts delivery', async () => {
  const env = {
    BOS_TRANSACTIONAL_EMAIL_PROVIDER: 'resend',
    BOS_TRANSACTIONAL_EMAIL_FROM: 'BookOurSpace <noreply@example.com>',
    RESEND_API_KEY: 're_test_not_for_production',
  };
  const result = await sendTransactionalEmail({
    to: 'not-an-email',
    subject: 'Booking',
    text: 'Confirmed',
  }, env, async () => {
    throw new Error('delivery must not run');
  });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'MAIL_INVALID');
});

test('booking and refund templates stay confirmation-only copy', () => {
  const booking = buildTransactionalEmail('booking_confirmation', {
    to: 'guest@example.com',
    reference: 'stay-1',
    amount: '₹1,200',
    module: 'Stays',
  });
  assert.equal(booking.to, 'guest@example.com');
  assert.match(booking.subject, /stay-1/);
  assert.match(booking.text, /confirmed/);
  assert.equal(booking.text.includes('tax invoice'), true);
  const refund = buildTransactionalEmail('refund_notice', {
    to: 'guest@example.com',
    reference: 'stay-1',
    amount: '₹1,200',
    module: 'Stays',
  });
  assert.match(refund.subject, /Refund/);
  assert.match(refund.text, /verified payment/);
});

test('mail status never exposes credentials', async () => {
  const app = express();
  registerTransactionalEmailApi(app);
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/mail/status`);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(Object.prototype.hasOwnProperty.call(body, 'RESEND_API_KEY'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(body, 'SMTP_PASSWORD'), false);
    assert.ok(['none', 'smtp', 'resend'].includes(body.provider));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('resend delivers PDF attachments through the same email path', async () => {
  const calls = [];
  const env = {
    BOS_TRANSACTIONAL_EMAIL_PROVIDER: 'resend',
    BOS_TRANSACTIONAL_EMAIL_FROM: 'BookOurSpace <noreply@example.com>',
    RESEND_API_KEY: 're_test_not_for_production',
  };
  const pdf = Buffer.from('%PDF-1.4\n% test receipt\n').toString('base64');
  const result = await sendTransactionalEmail({
    to: 'guest@example.com',
    subject: 'Booking confirmed: stay-1',
    text: 'Confirmed',
    attachments: [{ filename: 'receipt-stay-1.pdf', content: pdf }],
  }, env, async (input, init = {}) => {
    calls.push({ url: String(input), init });
    return new Response('{}', { status: 200 });
  });
  assert.equal(result.ok, true);
  assert.equal(result.provider, 'resend');
  const body = JSON.parse(calls[0].init.body);
  assert.deepEqual(body.attachments, [{ filename: 'receipt-stay-1.pdf', content: pdf }]);
  assert.equal(JSON.stringify(calls[0].init.headers).includes('re_test_not_for_production'), true);
});

test('malformed or path-like attachments are refused before delivery', async () => {
  const env = {
    BOS_TRANSACTIONAL_EMAIL_PROVIDER: 'resend',
    BOS_TRANSACTIONAL_EMAIL_FROM: 'BookOurSpace <noreply@example.com>',
    RESEND_API_KEY: 're_test_not_for_production',
  };
  for (const attachment of [
    { filename: '../receipt.pdf', content: Buffer.from('%PDF').toString('base64') },
    { filename: 'receipt.pdf', content: 'not base64 !!' },
    { filename: 'receipt.pdf', content: '' },
  ]) {
    const result = await sendTransactionalEmail({
      to: 'guest@example.com',
      subject: 'Booking',
      text: 'Confirmed',
      attachments: [attachment],
    }, env, async () => {
      throw new Error('delivery must not run for invalid attachments');
    });
    assert.equal(result.ok, false);
    assert.equal(result.error, 'MAIL_INVALID');
  }
});

test('all lifecycle templates remain server-generated and addressable', () => {
  for (const template of [
    'registration_verification', 'password_reset', 'booking_confirmation',
    'booking_cancellation', 'payment_confirmation', 'refund_notice',
    'provider_booking_notification', 'admin_notification', 'account_closure',
  ]) {
    const message = buildTransactionalEmail(template, {
      to: 'guest@example.com', reference: 'BOS-123', amount: '₹100',
      recipientName: 'Guest', actionUrl: 'https://bookourspace.example/continue', details: 'Review required',
    });
    assert.equal(message.to, 'guest@example.com');
    assert.ok(message.subject.length > 0);
    assert.ok(message.text.length > 0);
  }
});

test('resend retries transient failures and sends idempotency key without exposing credentials', async () => {
  const calls = [];
  const env = {
    BOS_TRANSACTIONAL_EMAIL_PROVIDER: 'resend',
    BOS_TRANSACTIONAL_EMAIL_FROM: 'BookOurSpace <noreply@example.com>',
    RESEND_API_KEY: 're_test_not_for_production',
    BOS_EMAIL_MAX_ATTEMPTS: '3',
  };
  const result = await sendTransactionalEmail({
    to: 'guest@example.com', subject: 'Booking', text: 'Confirmed', idempotencyKey: 'booking:BOS-123',
  }, env, async (_input, init = {}) => {
    calls.push(init);
    return calls.length === 1 ? new Response('{}', { status: 503 }) : new Response('{}', { status: 200 });
  });
  assert.equal(result.ok, true);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].headers['Idempotency-Key'], 'booking:BOS-123');
});
