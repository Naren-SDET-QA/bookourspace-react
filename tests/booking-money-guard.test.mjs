import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import pg from 'pg';

/**
 * Booking money fields are server-owned.
 *
 * Two independent controls are asserted:
 *   1. direct browser writes are not granted (the API/RPCs own the table), and
 *   2. even if a grant is ever reintroduced, a row trigger rejects client
 *      changes to payment state, QR material and money columns.
 *
 * The trigger test grants INSERT/UPDATE inside a transaction that is rolled
 * back, so the disposable database keeps the production privilege shape.
 */

const { Pool } = pg;
const connectionString = process.env.BOS_LISTINGS_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;

const CUSTOMER = 'b00c0000-1111-4111-8111-000000000001';
const BOOKING = 'booking-money-guard-1';

let pool;

async function asCustomerWithTableGrant(run) {
  const connection = await pool.connect();
  try {
    await connection.query('begin');
    await connection.query('grant insert, update on public.bookings to authenticated');
    await connection.query('set local role authenticated');
    await connection.query("select set_config('request.jwt.claim.sub', $1, true)", [CUSTOMER]);
    await connection.query("select set_config('request.jwt.claim.role', 'authenticated', true)");
    await connection.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: CUSTOMER, role: 'authenticated' }),
    ]);
    await run(connection);
  } finally {
    try { await connection.query('rollback'); } catch { /* connection already closed */ }
    connection.release();
  }
}

async function asCustomer(run) {
  const connection = await pool.connect();
  try {
    await connection.query('begin');
    await connection.query('set local role authenticated');
    await connection.query("select set_config('request.jwt.claim.sub', $1, true)", [CUSTOMER]);
    await connection.query("select set_config('request.jwt.claim.role', 'authenticated', true)");
    await connection.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: CUSTOMER, role: 'authenticated' }),
    ]);
    await run(connection);
  } finally {
    try { await connection.query('rollback'); } catch { /* connection already closed */ }
    connection.release();
  }
}

before(async () => {
  if (!connectionString) return;
  pool = new Pool({ connectionString });
  await pool.query(
    `insert into auth.users (id, email) values ($1, 'money.guard@bookourspace.test')
     on conflict (id) do nothing`,
    [CUSTOMER],
  );
  await pool.query(
    `insert into public.profiles (id, role, account_status, full_name, email, verified)
     values ($1, 'customer', 'active', 'Money Guard', 'money.guard@bookourspace.test', true)
     on conflict (id) do update set account_status = 'active', role = 'customer'`,
    [CUSTOMER],
  );
  await pool.query('delete from public.bookings where id = $1', [BOOKING]);
});

after(async () => {
  if (!pool) return;
  await pool.query('delete from public.bookings where id = $1', [BOOKING]).catch(() => {});
  await pool.query('delete from public.profiles where id = $1', [CUSTOMER]).catch(() => {});
  await pool.query('delete from auth.users where id = $1', [CUSTOMER]).catch(() => {});
  await pool.end();
});

dbTest('direct client writes to bookings are not granted', async () => {
  const result = await pool.query(
    `select has_table_privilege('authenticated', 'public.bookings', 'INSERT') as can_insert,
            has_table_privilege('authenticated', 'public.bookings', 'UPDATE') as can_update,
            has_table_privilege('authenticated', 'public.bookings', 'SELECT') as can_select`,
  );
  assert.equal(result.rows[0].can_select, true, 'read access is required for the customer booking list');
  assert.equal(result.rows[0].can_insert, false, 'bookings are created by server RPCs');
  assert.equal(result.rows[0].can_update, false, 'bookings are settled by server RPCs');
});

dbTest('the grant itself cannot be used to insert a paid booking', async () => {
  await assert.rejects(
    () => asCustomerWithTableGrant((connection) => connection.query(
      `insert into public.bookings
         (id, user_id, listing_id, listing_title, provider_id, customer_name,
          customer_phone, scheduled_date, scheduled_time, amount, status, payment_status)
       values ($1, $2, 'listing-1', 'Stay', 'provider-1', 'Guest', '9999999999',
               '2099-01-01', 'nightly', 1000, 'confirmed', 'verified')`,
      [BOOKING, CUSTOMER],
    )),
    (error) => /BOOKING_PAYMENT_FIELDS_SERVER_MANAGED/.test(String(error.message)),
  );
});

dbTest('the grant cannot insert verification or QR material', async () => {
  await assert.rejects(
    () => asCustomerWithTableGrant((connection) => connection.query(
      `insert into public.bookings
         (id, user_id, listing_id, listing_title, provider_id, customer_name,
          customer_phone, scheduled_date, scheduled_time, amount, status, qr_pass_token)
       values ($1, $2, 'listing-1', 'Stay', 'provider-1', 'Guest', '9999999999',
               '2099-01-01', 'nightly', 1000, 'confirmed', 'forged-token')`,
      [BOOKING, CUSTOMER],
    )),
    (error) => /BOOKING_PAYMENT_FIELDS_SERVER_MANAGED/.test(String(error.message)),
  );
});

dbTest('an ordinary unpaid booking and non-money edits still work', async () => {
  await asCustomerWithTableGrant(async (connection) => {
    await connection.query(
      `insert into public.bookings
         (id, user_id, listing_id, listing_title, provider_id, customer_name,
          customer_phone, scheduled_date, scheduled_time, amount, status)
       values ($1, $2, 'listing-1', 'Stay', 'provider-1', 'Guest', '9999999999',
               '2099-01-01', 'nightly', 1000, 'confirmed')`,
      [BOOKING, CUSTOMER],
    );
    await connection.query("update public.bookings set status = 'cancelled' where id = $1", [BOOKING]);
    const row = (await connection.query(
      'select payment_status, status, updated_at from public.bookings where id = $1',
      [BOOKING],
    )).rows[0];
    assert.equal(row.payment_status, 'pay_later');
    assert.equal(row.status, 'cancelled');
    assert.ok(row.updated_at);
  });
});

dbTest('the grant cannot promote a booking to paid or rewrite money fields', async () => {
  for (const assignment of [
    "payment_status = 'verified'",
    "payment_utr = 'forged-utr'",
    "qr_signature = 'forged-signature'",
    "qr_pass_token = 'forged-token'",
    'total_paise = 1',
    'refund_paise = 999999',
    "payment_mode = 'upi'",
  ]) {
    await assert.rejects(
      () => asCustomerWithTableGrant(async (connection) => {
        await connection.query(
          `insert into public.bookings
             (id, user_id, listing_id, listing_title, provider_id, customer_name,
              customer_phone, scheduled_date, scheduled_time, amount, status)
           values ($1, $2, 'listing-1', 'Stay', 'provider-1', 'Guest', '9999999999',
                   '2099-01-01', 'nightly', 1000, 'confirmed')`,
          [BOOKING, CUSTOMER],
        );
        await connection.query(`update public.bookings set ${assignment} where id = $1`, [BOOKING]);
      }),
      (error) => /BOOKING_PAYMENT_FIELDS_SERVER_MANAGED/.test(String(error.message)),
      `client update must be rejected: ${assignment}`,
    );
  }
});

dbTest('the server may set payment state', async () => {
  await pool.query(
    `insert into public.bookings
       (id, user_id, listing_id, listing_title, provider_id, customer_name,
        customer_phone, scheduled_date, scheduled_time, amount, status)
     values ($1, $2, 'listing-1', 'Stay', 'provider-1', 'Guest', '9999999999',
             '2099-01-01', 'nightly', 1000, 'confirmed')
     on conflict (id) do nothing`,
    [BOOKING, CUSTOMER],
  );
  await pool.query(
    `update public.bookings
        set payment_status = 'verified', payment_mode = 'upi', total_paise = 100000
      where id = $1`,
    [BOOKING],
  );
  const row = (await pool.query('select payment_status, payment_mode, total_paise from public.bookings where id = $1', [BOOKING])).rows[0];
  assert.equal(row.payment_status, 'verified');
  assert.equal(row.payment_mode, 'upi');
  assert.equal(Number(row.total_paise), 100000);
});
