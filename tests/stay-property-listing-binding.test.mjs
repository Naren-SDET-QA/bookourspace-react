import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import pg from 'pg';

/**
 * Phase 68 — stay inventory must be attached only to the caller's own listing.
 *
 * Before the binding migration, `stay_properties` INSERT/UPDATE policies checked
 * only the row's own owner_user_id/business_id. An authenticated user could
 * therefore attach a property (and room types/units) to a verified stay listing
 * they do not own: inventory squatting for the real owner and attacker-controlled
 * room data in the public projection.
 */

const { Pool } = pg;
const connectionString = process.env.BOS_LISTINGS_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;

const OWNER = 'b00c0000-2222-4222-8222-000000000001';
const ATTACKER = 'b00c0000-2222-4222-8222-000000000002';
const VICTIM_LISTING = 'stay-binding-victim-listing';
const ATTACKER_LISTING = 'stay-binding-attacker-listing';

let pool;

async function asUser(userId, run) {
  const connection = await pool.connect();
  try {
    await connection.query('begin');
    await connection.query('set local role authenticated');
    await connection.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
    await connection.query("select set_config('request.jwt.claim.role', 'authenticated', true)");
    await connection.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: userId, role: 'authenticated' }),
    ]);
    await run(connection);
  } finally {
    try { await connection.query('rollback'); } catch { /* connection already closed */ }
    connection.release();
  }
}

async function expectRlsViolation(promise, message) {
  try {
    await promise;
  } catch (error) {
    assert.equal(error.code, '42501', `${message}: expected an RLS violation, got ${error.code}`);
    return;
  }
  assert.fail(`${message}: the write must be rejected by row-level security`);
}

before(async () => {
  if (!connectionString) return;
  pool = new Pool({ connectionString });
  for (const [id, email, name] of [
    [OWNER, 'stay.binding.owner@bookourspace.test', 'Stay Owner'],
    [ATTACKER, 'stay.binding.attacker@bookourspace.test', 'Stay Attacker'],
  ]) {
    await pool.query(
      `insert into auth.users (id, email) values ($1, $2) on conflict (id) do nothing`,
      [id, email],
    );
    await pool.query(
      `insert into public.profiles (id, role, account_status, full_name, email, verified)
       values ($1, 'customer', 'active', $3, $2, true)
       on conflict (id) do update set account_status = 'active', verified = true`,
      [id, email, name],
    );
  }
  await pool.query('delete from public.stay_properties where listing_id in ($1, $2)', [VICTIM_LISTING, ATTACKER_LISTING]);
  await pool.query('delete from public.listings where id in ($1, $2)', [VICTIM_LISTING, ATTACKER_LISTING]);
  for (const [id, owner] of [[VICTIM_LISTING, OWNER], [ATTACKER_LISTING, ATTACKER]]) {
    await pool.query(
      // No stayLifecycle transition here: this test exercises the inventory
      // ownership binding, and the lifecycle guard is covered elsewhere.
      `insert into public.listings (id, owner_id, title, category_id, subcategory, entity_type, status)
       values ($1, $2, $1, 'stays', 'stays', 'stay', 'active')`,
      [id, owner],
    );
  }
});

after(async () => {
  if (!pool) return;
  await pool.query('delete from public.stay_properties where listing_id in ($1, $2)', [VICTIM_LISTING, ATTACKER_LISTING]).catch(() => {});
  await pool.query('delete from public.listings where id in ($1, $2)', [VICTIM_LISTING, ATTACKER_LISTING]).catch(() => {});
  await pool.query('delete from public.profiles where id in ($1, $2)', [OWNER, ATTACKER]).catch(() => {});
  await pool.query('delete from auth.users where id in ($1, $2)', [OWNER, ATTACKER]).catch(() => {});
  await pool.end();
});

dbTest('a customer cannot attach a property to a listing they do not own', async () => {
  await asUser(ATTACKER, async (connection) => {
    await expectRlsViolation(
      connection.query(
        `insert into public.stay_properties (listing_id, owner_user_id, name, city)
         values ($1, $2, 'Squatted Villa', 'Hyderabad')`,
        [VICTIM_LISTING, ATTACKER],
      ),
      'foreign listing insert',
    );
  });
});

dbTest('the listing owner can attach their own property', async () => {
  await asUser(OWNER, async (connection) => {
    const result = await connection.query(
      `insert into public.stay_properties (listing_id, owner_user_id, name, city)
       values ($1, $2, 'Verified Palm Villa', 'Hyderabad')
       returning id`,
      [VICTIM_LISTING, OWNER],
    );
    assert.equal(result.rowCount, 1);
  });
});

dbTest('an existing property cannot be re-pointed at another owner’s listing', async () => {
  const created = await pool.query(
    `insert into public.stay_properties (listing_id, owner_user_id, name, city)
     values ($1, $2, 'Attacker Home', 'Hyderabad') returning id`,
    [ATTACKER_LISTING, ATTACKER],
  );
  const propertyId = created.rows[0].id;
  try {
    await asUser(ATTACKER, async (connection) => {
      await expectRlsViolation(
        connection.query('update public.stay_properties set listing_id = $2 where id = $1', [
          propertyId,
          VICTIM_LISTING,
        ]),
        'foreign listing update',
      );
    });
  } finally {
    await pool.query('delete from public.stay_properties where id = $1', [propertyId]).catch(() => {});
  }
});

dbTest('a property cannot claim an owner_user_id that does not own the listing', async () => {
  await asUser(OWNER, async (connection) => {
    await expectRlsViolation(
      connection.query(
        `insert into public.stay_properties (listing_id, owner_user_id, name, city)
         values ($1, $2, 'Owner Mismatch', 'Hyderabad')`,
        [VICTIM_LISTING, ATTACKER],
      ),
      'owner mismatch insert',
    );
  });
});
