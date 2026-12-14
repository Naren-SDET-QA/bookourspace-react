import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { Pool } from 'pg';
import { startDisposablePostgres } from './lib/disposable-postgres.mjs';
import { ProviderListingRepository } from '../src/server/providerListingRepository.ts';

const OWNER = '00000000-0000-4000-8000-00000000b001';
let db;
let pool;
let repo;

before(async () => {
  db = await startDisposablePostgres({ dirPrefix: 'bos-scale-page.', database: 'scale_page' });
  pool = new Pool({ connectionString: db.url });
  await pool.query(`insert into auth.users (id,email) values ($1,'scale.owner@test') on conflict (id) do nothing`, [OWNER]);
  const rows = [];
  for (let i = 1; i <= 7; i += 1) {
    rows.push([
      `page-${i}`,
      OWNER,
      `Pagination listing ${i}`,
      i % 2 === 0 ? 'hotel_stay' : 'services',
      i % 2 === 0 ? 'budget' : 'home',
      'service',
      i * 100,
      'per month',
      'active',
      JSON.stringify({ provider: { name: `Provider ${i}` } }),
      new Date(Date.UTC(2026, 11, 10, 0, 0, i)).toISOString(),
    ]);
  }
  for (const row of rows) {
    await pool.query(
      `insert into public.listings (id, owner_id, title, category_id, subcategory, entity_type, price, price_unit, status, payload, updated_at, is_verified)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,true)`,
      row,
    );
  }
  repo = new ProviderListingRepository(db.url);
});

after(async () => {
  if (repo) await repo.close().catch(() => {});
  if (pool) await pool.end();
  if (db) db.stop();
});

test('public listings use stable keyset pagination with no duplicates across pages', async () => {
  const first = await repo.listPublicPage({ limit: 3 });
  assert.equal(first.listings.length, 3);
  assert.ok(first.nextCursor);
  const ids = first.listings.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length);

  const second = await repo.listPublicPage({ limit: 3, cursor: first.nextCursor });
  assert.equal(second.listings.length, 3);
  assert.equal(second.listings.some((l) => ids.includes(l.id)), false, 'page 2 must not repeat page 1 ids');

  const third = await repo.listPublicPage({ limit: 3, cursor: second.nextCursor });
  assert.equal(third.listings.length, 1);
  assert.equal(third.nextCursor, null);
  const all = [...first.listings, ...second.listings, ...third.listings].map((l) => l.id);
  assert.equal(all.length, 7);
  assert.equal(new Set(all).size, 7);
});

test('public listing filters and invalid cursors are bounded and explicit', async () => {
  const filtered = await repo.listPublicPage({ categoryId: 'hotel_stay', limit: 10 });
  assert.equal(filtered.listings.length, 3);
  assert.ok(filtered.listings.every((l) => l.categoryId === 'hotel_stay'));
  assert.equal((await repo.listPublicPage({ limit: 0 })).listings.length, 7, 'invalid limit falls back to default');
  await assert.rejects(() => repo.listPublicPage({ cursor: 'not-a-cursor' }), /INVALID_LISTING_CURSOR/);
});
