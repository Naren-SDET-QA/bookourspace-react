import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  clearTransientMarketplaceSession,
  consumeReloadToMarketplaceHub,
  isProtectedMarketplaceHash,
  MARKETPLACE_TRANSIENT_SESSION_KEYS,
  RELOAD_HUB_FLAG,
} from '../src/lib/marketplaceBaseState.ts';

function makeMarketplaceWindow({ hash = '#stays/airbnb', search = '?sf=checkIn=2026-12-15', navigationType = 'reload' } = {}) {
  const location = { pathname: '/', search, hash };
  const removed = [];
  const windowLike = {
    location,
    sessionStorage: {
      removeItem(key) { removed.push(key); },
    },
    history: {
      state: null,
      replaceState(_state, _title, url) {
        location.search = '';
        location.hash = '';
        location.pathname = String(url || '/').split('?')[0].split('#')[0] || '/';
      },
    },
    performance: {
      getEntriesByType: () => [{ type: navigationType }],
    },
  };
  return { windowLike, location, removed };
}

test('admin, provider and login hashes stay on refresh', () => {
  assert.equal(isProtectedMarketplaceHash('#admin'), true);
  assert.equal(isProtectedMarketplaceHash('#admin/users'), true);
  assert.equal(isProtectedMarketplaceHash('#provider'), true);
  assert.equal(isProtectedMarketplaceHash('#login'), true);
  assert.equal(isProtectedMarketplaceHash('#stays'), false);
  assert.equal(isProtectedMarketplaceHash('#stays/airbnb'), false);
  assert.equal(isProtectedMarketplaceHash('#pg'), false);
  assert.equal(isProtectedMarketplaceHash(''), false);
});

test('transient stay checkout and filter keys are listed for hub reset', () => {
  assert.ok(MARKETPLACE_TRANSIENT_SESSION_KEYS.includes('bos_stay_checkout_v1'));
  assert.ok(MARKETPLACE_TRANSIENT_SESSION_KEYS.includes('bos_stay_filters_v1'));
  assert.ok(MARKETPLACE_TRANSIENT_SESSION_KEYS.includes('bos_stay_booking_result_v1'));
});

test('clearTransientMarketplaceSession drops booking drafts and keeps other keys', () => {
  const data = new Map([
    ['bos_stay_checkout_v1', '{"listingId":"x"}'],
    ['bos_stay_filters_v1', 'checkIn=2026-12-15'],
    ['bos_language', 'te'],
  ]);
  const storage = {
    removeItem(key) { data.delete(key); },
    getItem(key) { return data.has(key) ? data.get(key) : null; },
  };
  clearTransientMarketplaceSession(storage);
  assert.equal(storage.getItem('bos_stay_checkout_v1'), null);
  assert.equal(storage.getItem('bos_stay_filters_v1'), null);
  assert.equal(storage.getItem('bos_language'), 'te');
});

test('App returns to the hub on hard refresh and sign-in', async () => {
  const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.match(app, /consumeReloadToMarketplaceHub\(\)/);
  assert.match(app, /clearTransientMarketplaceSession\(\)/);
  assert.match(app, /marketplaceHubHref\(\)/);
  assert.match(app, /bos-google-oauth-redirect/);
  assert.match(app, /landOnMarketplaceHub\(\)/);
  assert.doesNotMatch(app, /stayDraft/);
});

test('Stay 2 does not auto-open checkout from a leftover draft', async () => {
  const airbnb = await readFile(new URL('../src/components/AirbnbIndiaExperience.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(airbnb, /setCheckoutOpen\(true\)[\s\S]{0,80}readStayCheckoutDraft/);
  assert.doesNotMatch(airbnb, /const draft = readStayCheckoutDraft\(\);\s*const item = draft\?\.item/);
  assert.doesNotMatch(airbnb, /readStayCheckoutDraft/);
});

test('hard refresh of a customer module returns the hub and drops drafts', () => {
  const { windowLike, location, removed } = makeMarketplaceWindow();
  assert.equal(consumeReloadToMarketplaceHub(windowLike), true);
  assert.equal(location.hash, '');
  assert.equal(location.search, '');
  assert.ok(removed.includes('bos_stay_checkout_v1'));
  assert.ok(removed.includes('bos_stay_filters_v1'));
  assert.equal(windowLike[RELOAD_HUB_FLAG], true);
  assert.equal(consumeReloadToMarketplaceHub(windowLike), true);
});

test('hard refresh keeps admin, provider and login hashes', () => {
  for (const hash of ['#admin', '#admin/users', '#provider', '#login']) {
    const { windowLike, location } = makeMarketplaceWindow({ hash, search: '' });
    assert.equal(consumeReloadToMarketplaceHub(windowLike), false);
    assert.equal(location.hash, hash);
  }
});

test('typed deep links that are not a reload stay on the module', () => {
  const { windowLike, location } = makeMarketplaceWindow({ navigationType: 'navigate' });
  assert.equal(consumeReloadToMarketplaceHub(windowLike), false);
  assert.equal(location.hash, '#stays/airbnb');
});

test('login page clears the hash before reloading after sign-in', async () => {
  const login = await readFile(new URL('../src/components/SimpleLoginPage.tsx', import.meta.url), 'utf8');
  assert.match(login, /window\.history\.replaceState\(window\.history\.state, '', window\.location\.pathname \|\| '\/'\)/);
  assert.match(login, /window\.location\.reload\(\)/);
});
