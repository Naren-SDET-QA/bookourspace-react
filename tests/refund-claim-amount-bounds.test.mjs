import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import pg from 'pg';

/**
 * Refund approvals and offline payment claims are bounded by the money the
 * booking actually represents. Both values are written by SECURITY DEFINER
 * functions, so the bound lives in a trigger that cannot be bypassed by a
 * future function rewrite.
 */

const { Pool } = pg;
const connectionString = process.env.BOS_LISTINGS_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;

const OWNER = 'b00c0000-1111-4111-8111-000000000010';
const BOOKING = 'booking-amount-bound-1';
const LISTING = 'listing-amount-bound';
const INTENT = 'pi_amount_bound_1';

let pool;

before(async () => {
  if (!connectionString) return;
  pool = new Pool({ connectionString });
  await pool.query(
    `insert into auth.users (id, email) values ($1, 'amount.bound@bookourspace.test')
     on conflict (id) do nothing`,
    [OWNER],
  );
  await pool.query(
    `insert into public.profiles (id, role, account_status, full_name, email, verified)
     values ($1, 'provider', 'active', 'Amount Bound', 'amount.bound@bookourspace.test', true)
     on conflict (id) do update set account_status = 'active', role = 'provider'`,
    [OWNER],
  );
  await pool.query('delete from public.pg_booking_disputes where booking_id = $1', [BOOKING]);
  await pool.query('delete from public.pg_payment_claims where booking_id = $1', [BOOKING]);
  await pool.query('delete from public.payment_intents where booking_id = $1', [BOOKING]);
  await pool.query('delete from public.bookings where id = $1', [BOOKING]);
  await pool.query(
    `insert into public.listings (id, owner_id, title, category_id, subcategory, entity_type, status)
     values ($1, $2::uuid, 'Amount Bound Stay', 'stays', 'hotel', 'stay', 'active')
     on conflict (id) do update set owner_id = excluded.owner_id`,
    [LISTING, OWNER],
  );
  await pool.query(
    `insert into public.bookings
       (id, user_id, listing_id, listing_title, provider_id, customer_name,
        customer_phone, scheduled_date, scheduled_time, amount, status, total_paise, payment_status)
     values ($1, $2::uuid, $3, 'Stay', $2::text, 'Guest', '9999999999',
             '2099-01-01', 'nightly', 1000, 'confirmed', 100000, 'verified')`,
    [BOOKING, OWNER, LISTING],
  );
  await pool.query(
    `insert into public.payment_intents
       (id, user_id, purpose, listing_id, booking_id, amount_paise, payment_mode, provider, status, idempotency_key, expires_at)
     values ($1, $2::uuid, 'stay_booking', $4, $3, 100000, 'razorpay', 'razorpay', 'verified', $5, now() + interval '30 minutes')`,
    [INTENT, OWNER, BOOKING, LISTING, 'amount-bound-idem-1'],
  );
});

after(async () => {
  if (!pool) return;
  await pool.query('delete from public.pg_booking_disputes where booking_id = $1', [BOOKING]).catch(() => {});
  await pool.query('delete from public.pg_payment_claims where booking_id = $1', [BOOKING]).catch(() => {});
  await pool.query('delete from public.payment_intents where booking_id = $1', [BOOKING]).catch(() => {});
  await pool.query('delete from public.bookings where id = $1', [BOOKING]).catch(() => {});
  await pool.query('delete from public.listings where id = $1', [LISTING]).catch(() => {});
  await pool.query('delete from public.profiles where id = $1', [OWNER]).catch(() => {});
  await pool.query('delete from auth.users where id = $1', [OWNER]).catch(() => {});
  await pool.end();
});

dbTest('a dispute cannot approve more than the collected amount', async () => {
  await assert.rejects(
    () => pool.query(
      `insert into public.pg_booking_disputes
         (booking_id, opened_by, opener_role, category, reason, status, resolution, refund_approved_paise, resolved_by, resolved_at)
       values ($1, $2, 'admin', 'duplicate_charge', 'Customer was charged twice for one stay', 'resolved', 'Approve a refund for the duplicate charge', 500000, $2::uuid, now())`,
      [BOOKING, OWNER],
    ),
    (error) => /REFUND_EXCEEDS_COLLECTED/.test(String(error.message)),
  );
});

dbTest('a dispute may approve a refund within the collected amount', async () => {
  const result = await pool.query(
    `insert into public.pg_booking_disputes
       (booking_id, opened_by, opener_role, category, reason, status, resolution, refund_approved_paise, resolved_by, resolved_at)
     values ($1, $2, 'admin', 'duplicate_charge', 'Customer was charged twice for one stay', 'resolved', 'Approve a partial refund for the duplicate charge', 50000, $2::uuid, now())
     returning refund_approved_paise`,
    [BOOKING, OWNER],
  );
  assert.equal(Number(result.rows[0].refund_approved_paise), 50000);
});

dbTest('an offline payment claim cannot exceed the booking total', async () => {
  await assert.rejects(
    () => pool.query(
      `insert into public.pg_payment_claims
         (booking_id, claimed_by, method, reference, amount_paise)
       values ($1, $2, 'cash', 'receipt-0001', 500000)`,
      [BOOKING, OWNER],
    ),
    (error) => /CLAIM_EXCEEDS_BOOKING_TOTAL/.test(String(error.message)),
  );
});

dbTest('an offline payment claim within the booking total is accepted', async () => {
  const result = await pool.query(
    `insert into public.pg_payment_claims
       (booking_id, claimed_by, method, reference, amount_paise)
     values ($1, $2, 'cash', 'receipt-0002', 100000)
     returning amount_paise`,
    [BOOKING, OWNER],
  );
  assert.equal(Number(result.rows[0].amount_paise), 100000);
});
