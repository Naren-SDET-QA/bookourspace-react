import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canonicalizeServicesHash,
  hashForMarketSection,
  hashForPgListing,
  isModuleRootHash,
  parentModuleHash,
  parseMarketHash,
  pgListingIdFromHash,
  pinSectionRoute,
} from '../src/lib/marketplaceRoute.ts';
import { moduleForRoute } from '../src/modules/registry.ts';

test('retired Services style hashes rewrite to the Style 2 landing hash', () => {
  assert.equal(canonicalizeServicesHash('#services/old'), 'services');
  assert.equal(canonicalizeServicesHash('#services/1'), 'services');
  assert.equal(canonicalizeServicesHash('#services/noddyy'), 'services');
  assert.equal(canonicalizeServicesHash('#services/triangle'), 'services');
  assert.equal(canonicalizeServicesHash('#services'), 'services');
  assert.equal(canonicalizeServicesHash('#pg/style1'), 'pg/style1');
});

test('each marketplace module has an isolated hash that is not movies', () => {
  assert.equal(hashForMarketSection('pg_hostels'), 'pg');
  assert.equal(hashForMarketSection('classes'), 'classes');
  assert.equal(hashForMarketSection('venues'), 'venues');
  assert.equal(hashForMarketSection('services'), 'services');
  assert.equal(hashForMarketSection('hotel_stay'), 'stays');
  assert.equal(hashForMarketSection('movies'), 'movies');
  assert.notEqual(hashForMarketSection('pg_hostels'), hashForMarketSection('movies'));
});

test('PG nested hashes stay on PG and never resolve to movies', () => {
  for (const hash of ['#pg', '#pg/search', '#pg/pg/abc', '#pg/style3', 'pg/pg/xyz']) {
    const parsed = parseMarketHash(hash);
    assert.equal(parsed.section, 'pg_hostels', hash);
    assert.equal(parentModuleHash(hash), 'pg', hash);
    assert.equal(moduleForRoute(hash)?.id, 'pg', hash);
  }
  assert.equal(parseMarketHash('#movies').section, 'movies');
  assert.equal(parseMarketHash('#pg/pg/movie-1').section, 'pg_hostels');
  assert.equal(moduleForRoute('#pg/pg/movie-1')?.id, 'pg');
});

test('sub-section hashes return to their parent module', () => {
  assert.equal(parentModuleHash('#services/triangle'), 'services');
  assert.equal(parentModuleHash('#stays/airbnb'), 'stays');
  assert.equal(parentModuleHash('#classes/style3'), 'classes');
  assert.equal(parentModuleHash('#movies/style2'), 'movies');
  assert.equal(parentModuleHash('#venues/agenda'), 'venues');
  assert.equal(parentModuleHash('#halls/x'), 'venues');
  assert.equal(parentModuleHash('#hotels/old'), 'stays');
  assert.equal(parentModuleHash('#cinema/style1'), 'movies');
  assert.equal(parentModuleHash('#venue-abc'), 'venues');
  assert.equal(isModuleRootHash('#pg'), true);
  assert.equal(isModuleRootHash('#pg/search'), true);
  assert.equal(isModuleRootHash('#pg/pg/abc'), false);
  assert.equal(hashForPgListing('pg-boys-1'), 'pg/pg/pg-boys-1');
  assert.equal(pgListingIdFromHash('#pg/pg/pg-boys-1'), 'pg-boys-1');
  assert.equal(pgListingIdFromHash('#pg/pg/abc%2Fdef'), 'abc/def');
  assert.equal(pgListingIdFromHash('#pg/style3'), null);
  assert.equal(pgListingIdFromHash('#pg/search'), null);
  assert.equal(pgListingIdFromHash('#pg'), null);
  assert.equal(isModuleRootHash('#services/triangle'), false);
});

test('moduleForRoute matches nested hashes by module prefix', () => {
  assert.equal(moduleForRoute('#stays/airbnb')?.id, 'hotels');
  assert.equal(moduleForRoute('#services/triangle')?.id, 'services');
  assert.equal(moduleForRoute('#movies/style2')?.id, 'movies');
  assert.equal(moduleForRoute('#classes/style3')?.id, 'classes');
  assert.equal(moduleForRoute('#venues/x')?.id, 'function_hall');
  assert.equal(moduleForRoute('#hotels')?.id, 'hotels');
  assert.equal(moduleForRoute('#nope'), null);
});

test('pinSectionRoute preserves history.state and writes the hash', () => {
  const location = { pathname: '/', search: '', hash: '' };
  let state = { bosLocationPicker: true, keep: 1 };
  const events = [];
  const previousWindow = globalThis.window;
  globalThis.window = {
    location,
    history: {
      get state() { return state; },
      replaceState(next, _title, url) {
        state = next;
        const parsed = new URL(String(url), 'http://localhost/');
        location.pathname = parsed.pathname;
        location.search = parsed.search;
        location.hash = parsed.hash;
      },
      pushState(next, title, url) {
        this.replaceState(next, title, url);
      },
    },
    dispatchEvent(event) {
      events.push(event?.type || 'event');
      return true;
    },
  };
  globalThis.HashChangeEvent = class HashChangeEvent extends Event {
    constructor(type) { super(type); }
  };
  try {
    pinSectionRoute('pg', 'replace');
    assert.equal(location.hash, '#pg');
    assert.equal(state.bosLocationPicker, true);
    assert.equal(state.keep, 1);
    assert.ok(events.includes('hashchange'));
    pinSectionRoute('', 'replace');
    assert.equal(location.hash, '');
  } finally {
    globalThis.window = previousWindow;
  }
});
