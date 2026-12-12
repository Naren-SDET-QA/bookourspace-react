import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

/**
 * The three Phase 66 forward migrations must be re-runnable and leave the
 * expected enforcement in place. This is verified against the disposable
 * PostgreSQL cluster that `npm test` creates, after the normal migration chain.
 */

const { Pool } = pg;
const connectionString = process.env.BOS_LISTINGS_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILES = [
  'supabase/migrations/20261206120000_guard_booking_money_columns.sql',
  'supabase/migrations/20261206130000_pg_partial_refund_settlement.sql',
  'supabase/migrations/20261206140000_bound_refund_and_claim_amounts.sql',
];

dbTest('the new forward migrations are re-runnable and leave the guards enforced', async () => {
  const pool = new Pool({ connectionString });
  try {
    // Apply each file twice. Every statement is create-or-replace / drop-if-exists
    // or an idempotent grant/revoke, so a second pass must not fail.
    for (let pass = 1; pass <= 2; pass += 1) {
      for (const file of FILES) {
        await pool.query(readFileSync(path.join(ROOT, file), 'utf8'));
      }
    }

    const triggers = await pool.query(
      `select tgname from pg_trigger
        where not tgisinternal
          and tgname in ('guard_booking_money_columns',
                         'guard_dispute_refund_amount',
                         'guard_payment_claim_amount')`,
    );
    assert.deepEqual(
      triggers.rows.map((row) => row.tgname).sort(),
      ['guard_booking_money_columns', 'guard_dispute_refund_amount', 'guard_payment_claim_amount'],
    );

    const privileges = await pool.query(
      `select has_table_privilege('authenticated','public.bookings','INSERT') as auth_insert,
              has_table_privilege('authenticated','public.bookings','UPDATE') as auth_update,
              has_table_privilege('authenticated','public.bookings','SELECT') as auth_select`,
    );
    assert.equal(privileges.rows[0].auth_insert, false);
    assert.equal(privileges.rows[0].auth_update, false);
    assert.equal(privileges.rows[0].auth_select, true);

    const settlement = await pool.query(
      "select pg_get_functiondef('public.pg_razorpay_settle_verified_payment'::regproc) as def",
    );
    assert.match(settlement.rows[0].def, /p_payload_amount_paise <> v_booking\.refund_paise/);
    assert.match(settlement.rows[0].def, /REFUND_NOT_APPROVED/);
  } finally {
    await pool.end();
  }
});
