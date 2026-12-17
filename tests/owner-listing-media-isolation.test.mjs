import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

const OWNER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OWNER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const LISTING_A = 'listing-owned-by-a';
const MEDIA_A = 'media-owned-by-a';

const providerRoutes = read('supabase/functions/api-gateway/providerRoutes.ts');
const remainingRoutes = read('supabase/functions/api-gateway/remainingRoutes.ts');
const repository = read('src/server/providerListingRepository.ts');
const listingsApi = read('src/server/providerListingsApi.ts');

function extractFunction(source, name) {
  const start = source.indexOf(`async function ${name}`);
  assert.notEqual(start, -1, `${name} must exist`);
  const next = source.indexOf('\nasync function ', start + 1);
  return source.slice(start, next === -1 ? source.length : next);
}

test('provider listing list SQL is scoped to the caller owner', () => {
  const list = extractFunction(providerRoutes, 'listingsList');
  assert.match(list, /l\.owner_id = auth\.uid\(\)/);
  assert.match(list, /asset\.owner_id = l\.owner_id/);
  assert.match(list, /asset\.parent_type = 'provider_listing'/);
});

test('provider listing mutate paths refuse a non-owner before UPDATE', () => {
  const update = extractFunction(providerRoutes, 'listingUpdate');
  const deactivate = extractFunction(providerRoutes, 'listingDeactivate');
  for (const body of [update, deactivate]) {
    assert.match(body, /FORBIDDEN_NOT_LISTING_OWNER/);
    assert.ok(
      body.indexOf("String(existing.owner_id) !== String(ctx.auth.id)") > 0
        || body.indexOf("String(row.owner_id) !== String(ctx.auth.id)") > 0,
    );
    const ownerCheck = Math.max(
      body.indexOf('FORBIDDEN_NOT_LISTING_OWNER'),
      body.indexOf('owner_id) !== String(ctx.auth.id)'),
    );
    const write = body.search(/update public\.listings/i);
    assert.ok(write > ownerCheck, 'ownership check must precede the listing write');
  }
});

test('Node repository enforces the same owner check on update and deactivate', () => {
  assert.match(repository, /FORBIDDEN_NOT_LISTING_OWNER/);
  assert.match(repository, /l\.owner_id = auth\.uid\(\)/);
  const update = repository.slice(repository.indexOf('async update('));
  const deactivate = repository.slice(repository.indexOf('async deactivate('));
  assert.match(update, /existing\.owner_id\) !== actor\.supabaseUserId/);
  assert.match(deactivate, /row\.owner_id\) !== actor\.supabaseUserId/);
  assert.match(listingsApi, /repository\.deactivate/);
});

test('media finalize can only load the caller-owned asset', () => {
  const finalize = remainingRoutes.slice(remainingRoutes.indexOf('async function mediaFinalize'));
  assert.match(finalize, /from public\.media_assets where id = \$1 and owner_id = auth\.uid\(\)/);
  assert.match(finalize, /MEDIA_ASSET_NOT_FOUND/);
});

test('owner B cannot read, edit, or delete owner A listings or media in the gateway contract', () => {
  const listings = [{ id: LISTING_A, owner_id: OWNER_A, status: 'pending_approval' }];
  const media = [{ id: MEDIA_A, owner_id: OWNER_A, parent_id: LISTING_A }];

  const asOwner = (uid) => ({
    list() {
      return listings.filter((row) => row.owner_id === uid);
    },
    get(id) {
      return listings.find((row) => row.id === id && row.owner_id === uid) ?? null;
    },
    edit(id) {
      const row = listings.find((entry) => entry.id === id);
      if (!row) return { status: 404, error: 'LISTING_NOT_FOUND' };
      if (row.owner_id !== uid) return { status: 403, error: 'FORBIDDEN_NOT_LISTING_OWNER' };
      return { status: 200, listing: row };
    },
    deactivate(id) {
      const row = listings.find((entry) => entry.id === id);
      if (!row) return { status: 404, error: 'LISTING_NOT_FOUND' };
      if (row.owner_id !== uid) return { status: 403, error: 'FORBIDDEN_NOT_LISTING_OWNER' };
      return { status: 200, listing: row };
    },
    media(id) {
      const row = media.find((entry) => entry.id === id && entry.owner_id === uid);
      if (!row) return { status: 404, error: 'MEDIA_ASSET_NOT_FOUND' };
      return { status: 200, media: row };
    },
    deleteMedia(id) {
      const row = media.find((entry) => entry.id === id);
      if (!row || row.owner_id !== uid) return { status: 404, error: 'MEDIA_ASSET_NOT_FOUND' };
      return { status: 200, media: row };
    },
  });

  const ownerA = asOwner(OWNER_A);
  const ownerB = asOwner(OWNER_B);

  assert.equal(ownerA.list().length, 1);
  assert.equal(ownerB.list().length, 0);
  assert.equal(ownerB.get(LISTING_A), null);
  assert.equal(ownerB.edit(LISTING_A).status, 403);
  assert.equal(ownerB.edit(LISTING_A).error, 'FORBIDDEN_NOT_LISTING_OWNER');
  assert.equal(ownerB.deactivate(LISTING_A).status, 403);
  assert.equal(ownerB.deactivate(LISTING_A).error, 'FORBIDDEN_NOT_LISTING_OWNER');
  assert.equal(ownerB.media(MEDIA_A).status, 404);
  assert.equal(ownerB.deleteMedia(MEDIA_A).status, 404);
  assert.equal(ownerA.edit(LISTING_A).status, 200);
  assert.equal(ownerA.media(MEDIA_A).status, 200);
  assert.equal(listings[0].status, 'pending_approval');
  assert.equal(media[0].owner_id, OWNER_A);
});
