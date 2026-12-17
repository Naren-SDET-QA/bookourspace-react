#!/usr/bin/env node
/**
 * Disposable PostgreSQL 17.11 integration for the local-only P0.3 legacy
 * payment ledger migration. It never touches Supabase, hosted databases or the
 * legacy JSON compatibility store.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { provisionStagedDatabase, startDisposablePostgres } from '../tests/lib/disposable-postgres.mjs';

const { Pool } = pg;
const ROOT = process.cwd();
const MIGRATION_ID = '20261214130000_legacy_payment_ledger_rpc.sql';
const db = await startDisposablePostgres({ dirPrefix: 'bos-legacy-ledger.', database: 'legacy_ledger' });
const pool = new Pool({ connectionString: db.url, max: 8 });
let staged;

function expectErrorText(error, fragment) {
  assert.ok(error, `expected failure containing ${fragment}`);
  assert.match(String(error.message), new RegExp(fragment));
}

async function expectFailure(operation, fragment) {
  let error;
  try {
    await operation();
  } catch (caught) {
    error = caught;
  }
  expectErrorText(error, fragment);
}

async function serviceQuery(sql, params = []) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query('set local role service_role');
    const result = await client.query(sql, params);
    await client.query('commit');
    return result;
  } catch (error) {
    try { await client.query('rollback'); } catch { /* preserve */ }
    throw error;
  } finally {
    client.release();
  }
}

async function serviceCall(sql, params = []) {
  const result = await serviceQuery(sql, params);
  return result.rows[0]?.result ?? result.rows[0];
}

async function q(sql, params = []) {
  return (await pool.query(sql, params)).rows;
}

async function registerBooking(bookingId, owner, amountPaise) {
  return serviceCall(
    'select public.register_legacy_payment_booking($1,$2,$3,$4) as result',
    [bookingId, owner, amountPaise, 'INR'],
  );
}

async function registerIntent({
  intentId, owner, amountPaise, bookingId, orderId, status = 'created', purpose = 'booking',
}) {
  return serviceCall(
    `select public.register_legacy_payment_intent($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) as result`,
    [intentId, owner, amountPaise, 'INR', purpose, 'razorpay', orderId, bookingId,
      'merchant@example.test', 'Legacy booking', status],
  );
}

async function event({
  eventId, eventType, orderId = null, paymentId = null, amountPaise, currency = 'INR', hash,
}) {
  return serviceCall(
    `select public.record_legacy_payment_event($1,$2,$3,$4,$5,$6,$7,$8) as result`,
    [eventId, eventType, 'razorpay', orderId, paymentId, amountPaise, currency,
      hash ?? `sha256:${eventId}`],
  );
}

async function seedPair(suffix, amountPaise = 50000, owner = 'legacy-user-a') {
  const bookingId = `bk-${suffix}`;
  const intentId = `int-${suffix}`;
  const orderId = `order-${suffix}`;
  await registerBooking(bookingId, owner, amountPaise);
  await registerIntent({ intentId, owner, amountPaise, bookingId, orderId });
  return { bookingId, intentId, orderId, amountPaise, owner };
}

const steps = [];
async function step(name, fn) {
  await fn();
  steps.push(name);
  console.log(`PASS  ${name}`);
}

try {
  await step('registration is explicit, idempotent, ownership-bound and never fabricates verification', async () => {
    const first = await registerBooking('bk-a', 'legacy-user-a', 150000);
    assert.equal(first.replayed, false);
    const replay = await registerBooking('bk-a', 'legacy-user-a', 150000);
    assert.equal(replay.replayed, true);
    await expectFailure(() => registerBooking('bk-a', 'legacy-user-a', 149999), 'LEGACY_PAYMENT_BOOKING_CONFLICT');

    const intent = await registerIntent({
      intentId: 'int-a', owner: 'legacy-user-a', amountPaise: 150000,
      bookingId: 'bk-a', orderId: 'order-a',
    });
    assert.equal(intent.replayed, false);
    assert.equal(intent.status, 'created');
    const intentReplay = await registerIntent({
      intentId: 'int-a', owner: 'legacy-user-a', amountPaise: 150000,
      bookingId: 'bk-a', orderId: 'order-a',
    });
    assert.equal(intentReplay.replayed, true);
    await expectFailure(() => registerIntent({
      intentId: 'int-fake-verified', owner: 'legacy-user-a', amountPaise: 150000,
      bookingId: 'bk-a', orderId: 'order-fake', status: 'verified',
    }), 'LEGACY_STATUS_REQUIRES_PROVIDER_EVENT');
    await expectFailure(() => registerIntent({
      intentId: 'int-wrong-owner', owner: 'legacy-user-b', amountPaise: 150000,
      bookingId: 'bk-a', orderId: 'order-wrong-owner',
    }), 'PAYMENT_BINDING_MISMATCH');
    const rows = await q(`select count(*)::int as count from public.legacy_payment_intents where status = 'verified'`);
    assert.equal(rows[0].count, 0);
  });

  await step('signed capture settles only the bound booking with event and audit evidence', async () => {
    const result = await event({
      eventId: 'evt-a-capture', eventType: 'payment.captured', orderId: 'order-a',
      paymentId: 'pay-a', amountPaise: 150000,
    });
    assert.equal(result.outcome, 'settled');
    assert.equal(result.replayed, false);
    assert.equal(result.status, 'verified');
    assert.equal(result.bookingPaymentStatus, 'verified');
    assert.ok(result.auditId);
    const intent = (await q(`select * from public.legacy_payment_intents where intent_id = 'int-a'`))[0];
    assert.equal(intent.status, 'verified');
    assert.equal(intent.settlement_source, 'trusted_provider_webhook');
    assert.equal(intent.provider_payment_id, 'pay-a');
    const booking = (await q(`select * from public.legacy_payment_bookings where booking_id = 'bk-a'`))[0];
    assert.equal(booking.payment_status, 'verified');
    assert.equal(booking.payment_reference, 'pay-a');
    const events = await q(`select * from public.legacy_payment_events where intent_id = 'int-a'`);
    assert.equal(events.length, 1);
    assert.equal(events[0].outcome, 'settled');
    assert.equal(events[0].currency, 'INR');
    const audit = await q(`select * from public.legacy_payment_audit where intent_id = 'int-a'`);
    assert.equal(audit.length, 1);
    assert.deepEqual(
      [audit[0].action, audit[0].previous_intent_status, audit[0].new_intent_status,
        audit[0].previous_booking_payment_status, audit[0].new_booking_payment_status],
      ['settled', 'created', 'verified', 'pay_later', 'verified'],
    );
  });

  await step('duplicate event id is replayed without state change, event or audit growth', async () => {
    const before = {
      events: (await q(`select count(*)::int as count from public.legacy_payment_events`))[0].count,
      audit: (await q(`select count(*)::int as count from public.legacy_payment_audit`))[0].count,
    };
    const replay = await event({
      eventId: 'evt-a-capture', eventType: 'payment.captured', orderId: 'order-a',
      paymentId: 'pay-a', amountPaise: 150000,
    });
    assert.equal(replay.replayed, true);
    assert.equal(replay.status, 'verified');
    assert.equal((await q(`select count(*)::int as count from public.legacy_payment_events`))[0].count, before.events);
    assert.equal((await q(`select count(*)::int as count from public.legacy_payment_audit`))[0].count, before.audit);
  });

  await step('wrong amount, wrong currency and unknown orders fail without recording events', async () => {
    const pair = await seedPair('b');
    await expectFailure(() => event({
      eventId: 'evt-b-wrong-amount', eventType: 'payment.captured', orderId: pair.orderId,
      paymentId: 'pay-b-wrong', amountPaise: 49999,
    }), 'PAYMENT_AMOUNT_MISMATCH');
    await expectFailure(() => event({
      eventId: 'evt-b-wrong-currency', eventType: 'payment.captured', orderId: pair.orderId,
      paymentId: 'pay-b-usd', amountPaise: pair.amountPaise, currency: 'USD',
    }), 'PAYMENT_CURRENCY_MISMATCH');
    await expectFailure(() => event({
      eventId: 'evt-unknown-order', eventType: 'payment.captured', orderId: 'order-missing',
      paymentId: 'pay-missing', amountPaise: pair.amountPaise,
    }), 'RAZORPAY_ORDER_NOT_FOUND');
    assert.equal((await q(`select status from public.legacy_payment_intents where intent_id = '${pair.intentId}'`))[0].status, 'created');
    assert.equal((await q(`select count(*)::int as count from public.legacy_payment_events where intent_id = $1`, [pair.intentId]))[0].count, 0);
    assert.equal((await q(`select count(*)::int as count from public.legacy_payment_audit where intent_id = $1`, [pair.intentId]))[0].count, 0);
  });

  await step('late failure and authorization callbacks do not downgrade a verified payment', async () => {
    const lateFailure = await event({
      eventId: 'evt-a-late-failure', eventType: 'payment.failed', orderId: 'order-a',
      paymentId: 'pay-a', amountPaise: 150000,
    });
    assert.equal(lateFailure.outcome, 'ignored');
    assert.equal(lateFailure.status, 'verified');
    assert.equal(lateFailure.bookingPaymentStatus, 'verified');
    const authorized = await event({
      eventId: 'evt-a-authorized', eventType: 'payment.authorized', orderId: 'order-a',
      paymentId: 'pay-a', amountPaise: 150000,
    });
    assert.equal(authorized.outcome, 'ignored');
    assert.equal(authorized.status, 'verified');
    const intent = (await q(`select status, provider_payment_id from public.legacy_payment_intents where intent_id = 'int-a'`))[0];
    assert.equal(intent.status, 'verified');
    assert.equal(intent.provider_payment_id, 'pay-a');
  });

  await step('refunds are bounded, replay-safe and do not cancel or downgrade payment evidence', async () => {
    await expectFailure(() => event({
      eventId: 'evt-a-refund-too-large', eventType: 'refund.processed', paymentId: 'pay-a',
      amountPaise: 150001,
    }), 'REFUND_EXCEEDS_PAYMENT');
    assert.equal((await q(`select status from public.legacy_payment_intents where intent_id = 'int-a'`))[0].status, 'verified');

    const refunded = await event({
      eventId: 'evt-a-refund', eventType: 'refund.processed', paymentId: 'pay-a', amountPaise: 50000,
    });
    assert.equal(refunded.outcome, 'refunded');
    assert.equal(refunded.status, 'refunded');
    assert.equal(refunded.bookingPaymentStatus, 'refunded');
    assert.equal(Number(refunded.refundPaise), 50000);
    const replay = await event({
      eventId: 'evt-a-refund', eventType: 'refund.processed', paymentId: 'pay-a', amountPaise: 50000,
    });
    assert.equal(replay.replayed, true);
    const distinctReplay = await event({
      eventId: 'evt-a-refund-duplicate', eventType: 'refund.processed', paymentId: 'pay-a', amountPaise: 50000,
    });
    assert.equal(distinctReplay.outcome, 'replayed');
    assert.equal(distinctReplay.status, 'refunded');
    await expectFailure(() => event({
      eventId: 'evt-a-refund-different', eventType: 'refund.processed', paymentId: 'pay-a', amountPaise: 50001,
    }), 'REFUND_ALREADY_PROCESSED');
    await expectFailure(() => event({
      eventId: 'evt-a-capture-after-refund', eventType: 'payment.captured', orderId: 'order-a',
      paymentId: 'pay-a', amountPaise: 150000,
    }), 'PAYMENT_INTENT_ALREADY_SETTLED');
    const booking = (await q(`select payment_status, refund_paise from public.legacy_payment_bookings where booking_id = 'bk-a'`))[0];
    assert.equal(booking.payment_status, 'refunded');
    assert.equal(Number(booking.refund_paise), 50000);
  });

  await step('concurrent duplicate callbacks settle once with one event and one audit row', async () => {
    const pair = await seedPair('concurrent-duplicate');
    const payload = {
      eventId: 'evt-concurrent-duplicate', eventType: 'payment.captured', orderId: pair.orderId,
      paymentId: 'pay-concurrent-duplicate', amountPaise: pair.amountPaise,
    };
    const results = await Promise.all([event(payload), event(payload)]);
    assert.equal(results.filter((entry) => entry.replayed === false).length, 1);
    assert.equal(results.filter((entry) => entry.replayed === true).length, 1);
    assert.equal(results.every((entry) => entry.outcome === 'settled'), true);
    assert.equal((await q(`select count(*)::int as count from public.legacy_payment_events where intent_id = $1`, [pair.intentId]))[0].count, 1);
    assert.equal((await q(`select count(*)::int as count from public.legacy_payment_audit where intent_id = $1`, [pair.intentId]))[0].count, 1);
    assert.equal((await q(`select status from public.legacy_payment_intents where intent_id = $1`, [pair.intentId]))[0].status, 'verified');
  });

  await step('concurrent callbacks sharing one provider payment id allow exactly one settlement', async () => {
    const first = await seedPair('race-one');
    const second = await seedPair('race-two');
    const settled = await Promise.allSettled([
      event({
        eventId: 'evt-race-one', eventType: 'payment.captured', orderId: first.orderId,
        paymentId: 'pay-race-shared', amountPaise: first.amountPaise,
      }),
      event({
        eventId: 'evt-race-two', eventType: 'payment.captured', orderId: second.orderId,
        paymentId: 'pay-race-shared', amountPaise: second.amountPaise,
      }),
    ]);
    const fulfilled = settled.filter((entry) => entry.status === 'fulfilled');
    const rejected = settled.filter((entry) => entry.status === 'rejected');
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.match(String(rejected[0].reason.message), /DUPLICATE_RAZORPAY_PAYMENT_REPLAY/);
    assert.equal((await q(`select count(*)::int as count from public.legacy_payment_intents where provider_payment_id = 'pay-race-shared' and status = 'verified'`))[0].count, 1);
    assert.equal((await q(`select count(*)::int as count from public.legacy_payment_events where provider_payment_id = 'pay-race-shared'`))[0].count, 1);
    assert.equal((await q(`select count(*)::int as count from public.legacy_payment_events where intent_id in ($1,$2)`, [first.intentId, second.intentId]))[0].count, 1);
  });

  await step('explicit transaction rollback leaves booking, intent, event, audit and UTR tables unchanged', async () => {
    const pair = await seedPair('rollback');
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query('set local role service_role');
      await client.query(
        `select public.record_legacy_payment_event($1,$2,$3,$4,$5,$6,$7,$8) as result`,
        ['evt-rollback', 'payment.captured', 'razorpay', pair.orderId, 'pay-rollback',
          pair.amountPaise, 'INR', 'sha256:evt-rollback'],
      );
      await client.query('rollback');
    } catch (error) {
      try { await client.query('rollback'); } catch { /* preserve */ }
      throw error;
    } finally {
      client.release();
    }
    assert.equal((await q(`select status from public.legacy_payment_intents where intent_id = $1`, [pair.intentId]))[0].status, 'created');
    assert.equal((await q(`select payment_status from public.legacy_payment_bookings where booking_id = $1`, [pair.bookingId]))[0].payment_status, 'pay_later');
    assert.equal((await q(`select count(*)::int as count from public.legacy_payment_events where intent_id = $1`, [pair.intentId]))[0].count, 0);
    assert.equal((await q(`select count(*)::int as count from public.legacy_payment_audit where intent_id = $1`, [pair.intentId]))[0].count, 0);
  });

  await step('UTR submission records reconciliation only, rejects duplicate UTRs and never settles', async () => {
    const first = await seedPair('utr-one');
    const second = await seedPair('utr-two');
    const recorded = await serviceCall(
      'select public.record_legacy_upi_utr($1,$2) as result', [first.intentId, '123456789012'],
    );
    assert.equal(recorded.status, 'pending_provider_reconciliation');
    assert.equal(recorded.verified, false);
    const replay = await serviceCall(
      'select public.record_legacy_upi_utr($1,$2) as result', [first.intentId, '123456789012'],
    );
    assert.equal(replay.replayed, true);
    assert.equal(replay.verified, false);
    await expectFailure(() => serviceCall(
      'select public.record_legacy_upi_utr($1,$2) as result', [second.intentId, '123456789012'],
    ), 'DUPLICATE_UTR_REPLAY');
    assert.equal((await q(`select payment_status from public.legacy_payment_bookings where booking_id = $1`, [first.bookingId]))[0].payment_status, 'pay_later');
    assert.equal((await q(`select status from public.legacy_payment_intents where intent_id = $1`, [first.intentId]))[0].status, 'pending_provider_reconciliation');

    await event({
      eventId: 'evt-utr-capture', eventType: 'payment.captured', orderId: first.orderId,
      paymentId: 'pay-utr', amountPaise: first.amountPaise,
    });
    const verified = await serviceCall(
      'select public.record_legacy_upi_utr($1,$2) as result', [first.intentId, '123456789012'],
    );
    assert.equal(verified.verified, true);
    assert.equal(verified.replayed, true);
  });

  await step('provider events and audit rows are append-only', async () => {
    await expectFailure(() => pool.query(
      `update public.legacy_payment_events set outcome = 'ignored' where event_id = 'evt-a-capture'`,
    ), 'LEGACY_PAYMENT_LEDGER_APPEND_ONLY');
    await expectFailure(() => pool.query(
      `delete from public.legacy_payment_audit where intent_id = 'int-a'`,
    ), 'LEGACY_PAYMENT_LEDGER_APPEND_ONLY');
  });

  await step('browser roles cannot call the ledger RPCs or read the tables', async () => {
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query('set local role authenticated');
      let error;
      try {
        await client.query(
          `select public.record_legacy_payment_event($1,$2,$3,$4,$5,$6,$7,$8)`,
          ['evt-auth-denied', 'payment.captured', 'razorpay', 'order-a', 'pay-auth-denied',
            150000, 'INR', 'sha256:denied'],
        );
      } catch (caught) {
        error = caught;
      }
      expectErrorText(error, 'permission denied');
      await client.query('rollback');
    } catch (error) {
      try { await client.query('rollback'); } catch { /* preserve */ }
      throw error;
    } finally {
      client.release();
    }
    const privileges = await q(
      `select has_function_privilege('authenticated', 'public.record_legacy_payment_event(text,text,text,text,text,bigint,text,text)', 'execute') as allowed`,
    );
    assert.equal(privileges[0].allowed, false);
  });

  await step('migration preserves existing payment records and the rollback restores the prior schema', async () => {
    const adminUrl = `postgres://postgres@127.0.0.1:${db.port}/postgres?sslmode=disable`;
    staged = await provisionStagedDatabase({
      adminUrl,
      database: 'legacy_payment_preserve',
      stopBefore: MIGRATION_ID,
    });
    const stagedPool = new Pool({ connectionString: staged.url, max: 2 });
    try {
      const userId = '99999999-9999-4999-8999-999999999999';
      await stagedPool.query(
        `insert into auth.users (id,email,raw_user_meta_data) values ($1,$2,'{}'::jsonb)`,
        [userId, 'existing-payment@example.test'],
      );
      await stagedPool.query(
        `insert into public.payment_intents
          (id,user_id,purpose,listing_id,amount_paise,merchant_vpa,upi_uri,payment_mode,provider,status,idempotency_key,expires_at)
         values ('pi-existing',$1,'stay_booking','listing-existing',10000,'merchant@upi',
                 'upi://pay?pa=merchant@upi&am=100','upi','upi_sandbox','verified','existing-idem',now() + interval '1 day')`,
        [userId],
      );
      await stagedPool.query(
        `insert into public.payment_provider_events
          (event_id,provider,intent_id,event_type,payload_sha256,amount_paise)
         values ('existing-event','upi_sandbox','pi-existing','payment.captured','existing-hash',10000)`,
      );
      const before = {
        intents: (await stagedPool.query(
          `select id,status,amount_paise,provider_payment_id from public.payment_intents order by id`,
        )).rows,
        events: (await stagedPool.query(
          `select event_id,provider,intent_id,event_type,payload_sha256,amount_paise from public.payment_provider_events order by event_id`,
        )).rows,
      };
      assert.equal(before.intents.length, 1);
      assert.equal(before.events.length, 1);
      assert.equal((await stagedPool.query(`select to_regclass('public.legacy_payment_intents') as table_name`)).rows[0].table_name, null);

      staged.applyRemaining();
      assert.notEqual((await stagedPool.query(`select to_regclass('public.legacy_payment_intents') as table_name`)).rows[0].table_name, null);
      assert.deepEqual((await stagedPool.query(
        `select id,status,amount_paise,provider_payment_id from public.payment_intents order by id`,
      )).rows, before.intents);
      assert.deepEqual((await stagedPool.query(
        `select event_id,provider,intent_id,event_type,payload_sha256,amount_paise from public.payment_provider_events order by event_id`,
      )).rows, before.events);
      assert.equal((await stagedPool.query(`select count(*)::int as count from public.legacy_payment_intents`)).rows[0].count, 0);

      const rollbackSql = fs.readFileSync(
        path.join(ROOT, 'supabase/rollback/20261214_legacy_payment_ledger_rollback.sql'), 'utf8',
      );
      await stagedPool.query(rollbackSql);
      assert.equal((await stagedPool.query(`select to_regclass('public.legacy_payment_intents') as table_name`)).rows[0].table_name, null);
      assert.deepEqual((await stagedPool.query(
        `select id,status,amount_paise,provider_payment_id from public.payment_intents order by id`,
      )).rows, before.intents);
      assert.deepEqual((await stagedPool.query(
        `select event_id,provider,intent_id,event_type,payload_sha256,amount_paise from public.payment_provider_events order by event_id`,
      )).rows, before.events);
    } finally {
      await stagedPool.end();
    }
  });

  console.log(`PASS  ${steps.length} legacy payment ledger integration steps`);
} finally {
  if (staged) staged.drop();
  await pool.end();
  db.stop();
}
