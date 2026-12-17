import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import pg from 'pg';

/**
 * Legacy payment endpoints in explicit PostgreSQL ledger mode
 * (BOS_LEGACY_PAYMENT_LEDGER=postgres). JSON mode remains the default and is
 * covered by payment-settlement-safety and razorpay-sandbox-webhook.
 */

const { Pool } = pg;
const connectionString = process.env.BOS_TEST_DATABASE_URL || process.env.BOS_LISTINGS_DATABASE_URL || '';
const skip = !connectionString;
const WEBHOOK_SECRET = 'ledger-endpoints-webhook-secret-local';
const KEY_SECRET = 'ledger-endpoints-key-secret-local';
const SESSION_SECRET = 'ledger-endpoints-session-secret-local';
const CUSTOMER = 'USR-LEDGER-C';
const OTHER = 'USR-LEDGER-OTHER';

let child;
let serverUrl;
let storePath;
let tempDir;
let pool;
let store;

function freePort() {
  return new Promise((resolve, reject) => {
    const socket = net.createServer();
    socket.once('error', reject);
    socket.listen(0, '127.0.0.1', () => {
      const { port } = socket.address();
      socket.close(() => resolve(port));
    });
  });
}

function sessionToken(userId = CUSTOMER, role = 'customer') {
  const payload = Buffer.from(JSON.stringify({
    userId, email: `${userId.toLowerCase()}@example.test`, role, name: userId,
    authProvider: 'phone', issuedAt: Date.now(), expiresAt: Date.now() + 10 * 60_000,
  })).toString('base64url');
  return `${payload}.${createHmac('sha256', `${SESSION_SECRET}:SESSION_TOKEN_V2`).update(payload).digest('hex')}`;
}

function booking(id, totalAmount, customerUserId = CUSTOMER) {
  return {
    id,
    idempotencyKey: `idem-${id}`,
    listingId: `listing-${id}`,
    listingTitle: `Listing ${id}`,
    providerId: 'PROV-LEDGER',
    customerUserId,
    customerName: 'Ledger Customer',
    customerPhone: '9000000000',
    customerAddress: 'Hyderabad',
    scheduledDate: '2099-01-10',
    timeSlot: '10:00 AM',
    totalAmount,
    paymentMode: 'pay_qr',
    paymentGateway: 'razorpay',
    paymentStatus: 'pay_later',
    status: 'confirmed',
    passCode: `PASS-${id}`,
    qrSignature: 'signature',
    qrPassToken: 'token',
    createdAt: new Date().toISOString(),
  };
}

function intent(id, orderId, amount, bookingId) {
  return {
    id,
    intentId: id,
    ownerUserId: CUSTOMER,
    userId: CUSTOMER,
    bookingId,
    purpose: 'booking',
    amount,
    amountInPaise: Math.round(amount * 100),
    currency: 'INR',
    razorpayOrderId: orderId,
    status: 'created',
    provider: 'razorpay',
    createdAt: new Date().toISOString(),
  };
}

async function readStore() {
  return JSON.parse(await fs.readFile(storePath, 'utf8'));
}

async function writeStore(value) {
  await fs.writeFile(storePath, JSON.stringify(value), 'utf8');
}

async function seedLedgerPair({
  suffix, amountPaise = 150000, owner = CUSTOMER, orderId, withMirror = true,
}) {
  const bookingId = `bk-ledger-${suffix}`;
  const intentId = `INT-LEDGER-${suffix}`;
  const order = orderId || `order_ledger_${suffix}`;
  await pool.query(
    'select public.register_legacy_payment_booking($1,$2,$3,$4) as result',
    [bookingId, owner, amountPaise, 'INR'],
  );
  await pool.query(
    `select public.register_legacy_payment_intent($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) as result`,
    [intentId, owner, amountPaise, 'INR', 'booking', 'razorpay', order, bookingId,
      'merchant@example.test', `Listing ${suffix}`, 'created'],
  );
  if (withMirror) {
    const current = await readStore();
    current.bookings.push(booking(bookingId, amountPaise / 100, owner));
    current.paymentIntents[intentId] = intent(intentId, order, amountPaise / 100, bookingId);
    await writeStore(current);
  }
  return { bookingId, intentId, orderId: order, amountPaise };
}

async function post(pathname, body, { token = sessionToken(), headers = {}, raw = null } = {}) {
  const response = await fetch(`${serverUrl}${pathname}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: raw ?? JSON.stringify(body),
  });
  return { status: response.status, data: await response.json().catch(() => ({})) };
}

function signedWebhook(raw, eventId) {
  return {
    raw,
    headers: {
      'x-razorpay-signature': createHmac('sha256', WEBHOOK_SECRET).update(raw).digest('hex'),
      'x-razorpay-event-id': eventId,
    },
  };
}

function capturePayload(orderId, paymentId, paise, currency = 'INR') {
  return {
    event: 'payment.captured',
    payload: { payment: { entity: { id: paymentId, order_id: orderId, amount: paise, currency } } },
  };
}

async function startServer() {
  const port = await freePort();
  serverUrl = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'server.ts'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      BOS_SERVER_HMAC_SECRET: SESSION_SECRET,
      BOS_LISTINGS_DATABASE_URL: connectionString,
      BOS_LEGACY_PAYMENT_LEDGER: 'postgres',
      BOS_TEST_AUTHORITATIVE_STORE_PATH: storePath,
      BOS_UPI_MERCHANT_VPA: '',
      RAZORPAY_KEY_ID: '',
      RAZORPAY_KEY_SECRET: '',
      RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
      BOS_PAYMENT_SANDBOX: '',
    },
    stdio: ['ignore', 'ignore', 'ignore'],
  });
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`server exited (${child.exitCode})`);
    try {
      const response = await fetch(`${serverUrl}/api/auth/me`);
      if (response.status === 401) return;
    } catch { /* wait */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('ledger test server did not become ready');
}

async function stopServer() {
  if (child && child.exitCode === null) {
    child.kill('SIGTERM');
    await new Promise((resolve) => child.once('exit', resolve));
  }
  child = undefined;
}

before(async () => {
  if (skip) return;
  pool = new Pool({ connectionString, max: 4 });
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bos-ledger-endpoints-'));
  storePath = path.join(tempDir, 'store.json');
  store = {
    seatLocks: {},
    bookings: [],
    enquiries: [],
    paymentIntents: {},
    usedUtrs: {},
    usedRazorpayPaymentIds: {},
    razorpayWebhookEvents: {},
    checkedInPasses: {},
    passVerificationAudit: [],
    users: [],
    notifications: [],
    notificationCampaigns: [],
    providerListings: {},
    adminModules: {},
    revokedTokens: {},
  };
  await writeStore(store);
  await startServer();
});

after(async () => {
  if (skip) return;
  await stopServer();
  await pool?.end();
  if (tempDir) await fs.rm(tempDir, { recursive: true, force: true });
});

const ledgerTest = (name, fn) => test(name, { skip }, fn);

ledgerTest('Razorpay webhook validates signature/event identity and settles atomically through the ledger', async () => {
  const seed = await seedLedgerPair({ suffix: 'capture' });
  const payload = capturePayload(seed.orderId, 'pay_ledger_capture', seed.amountPaise);
  const raw = JSON.stringify(payload);
  const signed = signedWebhook(raw, 'evt-ledger-capture');
  const first = await post('/api/payments/razorpay/webhook', null, signed);
  assert.equal(first.status, 200, JSON.stringify(first.data));
  assert.equal(first.data.replayed, false);
  assert.equal(first.data.intentId, seed.intentId);
  assert.equal(first.data.bookingId, seed.bookingId);
  assert.equal(first.data.status, 'verified');
  assert.equal(first.data.bookingSettlement, true);

  const ledgerIntent = (await pool.query(
    `select status, settlement_source, provider_payment_id from public.legacy_payment_intents where intent_id = $1`,
    [seed.intentId],
  )).rows[0];
  assert.deepEqual(ledgerIntent, {
    status: 'verified',
    settlement_source: 'trusted_provider_webhook',
    provider_payment_id: 'pay_ledger_capture',
  });
  const ledgerBooking = (await pool.query(
    `select payment_status, payment_reference from public.legacy_payment_bookings where booking_id = $1`,
    [seed.bookingId],
  )).rows[0];
  assert.equal(ledgerBooking.payment_status, 'verified');
  assert.equal(ledgerBooking.payment_reference, 'pay_ledger_capture');
  const events = (await pool.query(
    `select event_id, outcome from public.legacy_payment_events where intent_id = $1`,
    [seed.intentId],
  )).rows;
  assert.deepEqual(events, [{ event_id: 'evt-ledger-capture', outcome: 'settled' }]);
  const audit = (await pool.query(
    `select action from public.legacy_payment_audit where intent_id = $1`,
    [seed.intentId],
  )).rows;
  assert.deepEqual(audit, [{ action: 'settled' }]);

  const mirrored = await readStore();
  assert.equal(mirrored.bookings.find((entry) => entry.id === seed.bookingId).paymentStatus, 'verified');
  assert.equal(mirrored.bookings.find((entry) => entry.id === seed.bookingId).paymentReference, 'pay_ledger_capture');
  assert.equal(mirrored.paymentIntents[seed.intentId].status, 'verified');
  assert.ok(mirrored.razorpayWebhookEvents['evt-ledger-capture']);

  const replay = await post('/api/payments/razorpay/webhook', null, signedWebhook(raw, 'evt-ledger-capture'));
  assert.equal(replay.status, 200);
  assert.equal(replay.data.replayed, true);
  const counts = (await pool.query(
    `select (select count(*)::int from public.legacy_payment_events where intent_id = $1) as events,
            (select count(*)::int from public.legacy_payment_audit where intent_id = $1) as audit`,
    [seed.intentId],
  )).rows[0];
  assert.deepEqual(counts, { events: 1, audit: 1 });

  const wrongAmountRaw = JSON.stringify(capturePayload(seed.orderId, 'pay_wrong', seed.amountPaise - 1));
  const wrongAmount = await post('/api/payments/razorpay/webhook', null, signedWebhook(wrongAmountRaw, 'evt-ledger-wrong-amount'));
  assert.equal(wrongAmount.status, 400);
  assert.equal(wrongAmount.data.error, 'PAYMENT_AMOUNT_MISMATCH');
  const wrongCurrencyRaw = JSON.stringify(capturePayload(seed.orderId, 'pay_usd', seed.amountPaise, 'USD'));
  const wrongCurrency = await post('/api/payments/razorpay/webhook', null, signedWebhook(wrongCurrencyRaw, 'evt-ledger-wrong-currency'));
  assert.equal(wrongCurrency.status, 400);
  assert.equal(wrongCurrency.data.error, 'PAYMENT_CURRENCY_MISMATCH');
  assert.equal((await pool.query(
    `select count(*)::int as count from public.legacy_payment_events where event_id in ('evt-ledger-wrong-amount','evt-ledger-wrong-currency')`,
  )).rows[0].count, 0);
});

ledgerTest('webhook rejects forged signatures, missing event ids, unsupported events and cross-payment replays', async () => {
  const forged = await post('/api/payments/razorpay/webhook', { event: 'payment.captured' }, {
    headers: { 'x-razorpay-signature': 'deadbeef', 'x-razorpay-event-id': 'evt-forged' },
  });
  assert.equal(forged.status, 401);
  assert.equal(forged.data.error, 'INVALID_WEBHOOK_SIGNATURE');

  const raw = JSON.stringify({ event: 'payment.captured', payload: {} });
  const missingId = await post('/api/payments/razorpay/webhook', null, {
    raw,
    headers: { 'x-razorpay-signature': createHmac('sha256', WEBHOOK_SECRET).update(raw).digest('hex') },
  });
  assert.equal(missingId.status, 400);
  assert.equal(missingId.data.error, 'PROVIDER_EVENT_ID_REQUIRED');

  const unsupportedRaw = JSON.stringify({ event: 'payment.dispute.created', payload: {} });
  const unsupported = await post('/api/payments/razorpay/webhook', null, signedWebhook(unsupportedRaw, 'evt-unsupported-ledger'));
  assert.equal(unsupported.status, 202);
  assert.equal(unsupported.data.ignored, true);
  assert.equal((await pool.query(
    `select count(*)::int as count from public.legacy_payment_events where event_id = 'evt-unsupported-ledger'`,
  )).rows[0].count, 0);

  const first = await seedLedgerPair({ suffix: 'owner-one', withMirror: false });
  const second = await seedLedgerPair({ suffix: 'owner-two', withMirror: false });
  const captureRaw = JSON.stringify(capturePayload(first.orderId, 'pay_ledger_shared', first.amountPaise));
  assert.equal((await post('/api/payments/razorpay/webhook', null, signedWebhook(captureRaw, 'evt-shared-one'))).status, 200);
  const replayRaw = JSON.stringify(capturePayload(second.orderId, 'pay_ledger_shared', second.amountPaise));
  const duplicate = await post('/api/payments/razorpay/webhook', null, signedWebhook(replayRaw, 'evt-shared-two'));
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.data.error, 'DUPLICATE_RAZORPAY_PAYMENT_REPLAY');
  assert.equal((await pool.query(
    `select status from public.legacy_payment_intents where intent_id = $1`, [second.intentId],
  )).rows[0].status, 'created');
});

ledgerTest('webhook refund and late-failure handling preserves verified state and bounds', async () => {
  const seed = await seedLedgerPair({ suffix: 'refund' });
  const raw = JSON.stringify(capturePayload(seed.orderId, 'pay_ledger_refund', seed.amountPaise));
  assert.equal((await post('/api/payments/razorpay/webhook', null, signedWebhook(raw, 'evt-refund-capture'))).status, 200);

  const lateFailure = await post('/api/payments/razorpay/webhook', null, signedWebhook(
    JSON.stringify({ event: 'payment.failed', payload: { payment: { entity: { id: 'pay_ledger_refund', order_id: seed.orderId, amount: seed.amountPaise, currency: 'INR' } } } }),
    'evt-refund-late-failure',
  ));
  assert.equal(lateFailure.status, 200);
  assert.equal(lateFailure.data.status, 'verified');
  assert.equal((await pool.query(
    `select status from public.legacy_payment_intents where intent_id = $1`, [seed.intentId],
  )).rows[0].status, 'verified');

  const tooLarge = await post('/api/payments/razorpay/webhook', null, signedWebhook(
    JSON.stringify({ event: 'refund.processed', payload: { refund: { entity: { payment_id: 'pay_ledger_refund', amount: seed.amountPaise + 1, currency: 'INR' } } } }),
    'evt-refund-too-large',
  ));
  assert.equal(tooLarge.status, 400);
  assert.equal(tooLarge.data.error, 'REFUND_EXCEEDS_PAYMENT');

  const refundRaw = JSON.stringify({ event: 'refund.processed', payload: { refund: { entity: { payment_id: 'pay_ledger_refund', amount: 50000, currency: 'INR' } } } });
  const refund = await post('/api/payments/razorpay/webhook', null, signedWebhook(refundRaw, 'evt-refund-ok'));
  assert.equal(refund.status, 200);
  assert.equal(refund.data.status, 'refunded');
  assert.equal(refund.data.refundPaise, 50000);
  const intent = (await pool.query(
    `select status, refund_paise from public.legacy_payment_intents where intent_id = $1`, [seed.intentId],
  )).rows[0];
  assert.equal(intent.status, 'refunded');
  assert.equal(Number(intent.refund_paise), 50000);
  const booking = (await pool.query(
    `select payment_status, refund_paise from public.legacy_payment_bookings where booking_id = $1`, [seed.bookingId],
  )).rows[0];
  assert.equal(booking.payment_status, 'refunded');
  assert.equal(Number(booking.refund_paise), 50000);

  const refundReplay = await post('/api/payments/razorpay/webhook', null, signedWebhook(refundRaw, 'evt-refund-ok'));
  assert.equal(refundReplay.status, 200);
  assert.equal(refundReplay.data.replayed, true);
});

ledgerTest('checkout verify uses ledger event identity, ownership checks and replay behavior', async () => {
  await stopServer();
  // Restart with test Razorpay keys for the signed checkout verification route.
  const portServer = await freePort();
  serverUrl = `http://127.0.0.1:${portServer}`;
  child = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'server.ts'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(portServer),
      BOS_SERVER_HMAC_SECRET: SESSION_SECRET,
      BOS_LISTINGS_DATABASE_URL: connectionString,
      BOS_LEGACY_PAYMENT_LEDGER: 'postgres',
      BOS_TEST_AUTHORITATIVE_STORE_PATH: storePath,
      RAZORPAY_KEY_ID: 'rzp_test_ledger',
      RAZORPAY_KEY_SECRET: KEY_SECRET,
      RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
    },
    stdio: ['ignore', 'ignore', 'ignore'],
  });
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`server exited (${child.exitCode})`);
    try {
      if ((await fetch(`${serverUrl}/api/auth/me`)).status === 401) break;
    } catch { /* wait */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  const seed = await seedLedgerPair({ suffix: 'verify' });
  const paymentId = 'pay_ledger_verify';
  const signature = createHmac('sha256', KEY_SECRET).update(`${seed.orderId}|${paymentId}`).digest('hex');
  const body = {
    intentId: seed.intentId,
    razorpayOrderId: seed.orderId,
    razorpayPaymentId: paymentId,
    razorpaySignature: signature,
  };
  const verified = await post('/api/payments/razorpay/verify', body);
  assert.equal(verified.status, 200, JSON.stringify(verified.data));
  assert.equal(verified.data.verified, true);
  assert.equal(verified.data.bookingId, seed.bookingId);
  assert.equal(typeof verified.data.paymentVerificationToken, 'string');
  assert.equal((await pool.query(
    `select status, provider_payment_id from public.legacy_payment_intents where intent_id = $1`, [seed.intentId],
  )).rows[0].status, 'verified');
  const replay = await post('/api/payments/razorpay/verify', body);
  assert.equal(replay.status, 200);
  assert.equal(replay.data.replayed, true);
  assert.equal((await pool.query(
    `select count(*)::int as count from public.legacy_payment_events where intent_id = $1`, [seed.intentId],
  )).rows[0].count, 1);
  const wrongOwner = await post('/api/payments/razorpay/verify', body, { token: sessionToken(OTHER) });
  assert.equal(wrongOwner.status, 403);
  assert.equal(wrongOwner.data.error, 'INTENT_NOT_OWNED_BY_SESSION');
  const wrongOrder = await post('/api/payments/razorpay/verify', { ...body, razorpayOrderId: 'order_wrong' });
  assert.notEqual(wrongOrder.status, 200);
});

ledgerTest('verify-upi records reconciliation in the ledger, blocks duplicate UTRs and never settles', async () => {
  const first = await seedLedgerPair({ suffix: 'utr-one' });
  const second = await seedLedgerPair({ suffix: 'utr-two' });
  const recorded = await post('/api/payments/verify-upi', {
    intentId: first.intentId, utrNumber: '777777777777',
  });
  assert.equal(recorded.status, 503);
  assert.equal(recorded.data.verified, false);
  assert.equal(recorded.data.status, 'pending_provider_reconciliation');
  assert.equal((await pool.query(
    `select status, utr_number, settlement_source from public.legacy_payment_intents where intent_id = $1`,
    [first.intentId],
  )).rows[0].status, 'pending_provider_reconciliation');
  const mirror = await readStore();
  assert.equal(mirror.paymentIntents[first.intentId].status, 'pending_provider_reconciliation');
  assert.equal(mirror.usedUtrs['777777777777'].status, 'pending_provider_reconciliation');

  const replay = await post('/api/payments/verify-upi', { intentId: first.intentId, utrNumber: '777777777777' });
  assert.equal(replay.status, 503);
  assert.equal(replay.data.status, 'pending_provider_reconciliation');
  const duplicate = await post('/api/payments/verify-upi', { intentId: second.intentId, utrNumber: '777777777777' });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.data.error, 'DUPLICATE_UTR_REPLAY');
  const invalid = await post('/api/payments/verify-upi', { intentId: first.intentId, utrNumber: 'bad' });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.data.error, 'INVALID_UTR_FORMAT');
  const wrongOwner = await post('/api/payments/verify-upi', {
    intentId: first.intentId, utrNumber: '888888888888',
  }, { token: sessionToken(OTHER) });
  assert.equal(wrongOwner.status, 403);
  assert.equal(wrongOwner.data.error, 'PAYMENT_INTENT_OWNER_MISMATCH');
});

ledgerTest('create-order refuses a ledger-settled booking even when the JSON projection is stale', async () => {
  const seed = await seedLedgerPair({ suffix: 'settled' });
  await pool.query(
    `select public.record_legacy_payment_event($1,$2,$3,$4,$5,$6,$7,$8) as result`,
    ['evt-seed-settled', 'payment.captured', 'razorpay', seed.orderId, 'pay_seed_settled',
      seed.amountPaise, 'INR', 'sha256:seed-settled'],
  );
  const store = await readStore();
  store.bookings.find((entry) => entry.id === seed.bookingId).paymentStatus = 'pay_later';
  await writeStore(store);
  const response = await post('/api/payments/razorpay/create-order', {
    bookingId: seed.bookingId, amount: seed.amountPaise / 100,
  });
  assert.equal(response.status, 409);
  assert.equal(response.data.error, 'BOOKING_ALREADY_SETTLED');
});
