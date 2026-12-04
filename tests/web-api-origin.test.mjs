import assert from 'node:assert/strict';
import test from 'node:test';
import {
  WEB_API_ORIGIN_VAR,
  isWebApiRequest,
  resolveWebApiOrigin,
  routeWebApiRequest,
} from '../src/lib/webApiOrigin.ts';

const CURRENT = 'https://bookourspace.com';
const API = 'https://api.bookourspace.com';

test('an unset origin disables routing', () => {
  assert.equal(resolveWebApiOrigin({}), '');
  assert.deepEqual(routeWebApiRequest('/api/health', undefined, { origin: '', currentOrigin: CURRENT }), [
    '/api/health',
    undefined,
  ]);
});

test('a valid origin is normalised to its origin', () => {
  assert.equal(resolveWebApiOrigin({ VITE_WEB_API_ORIGIN: 'https://api.bookourspace.com' }), API);
});

test('unsafe origins are rejected', () => {
  const cases = [
    ['api.bookourspace.com', /absolute HTTP\(S\) origin/],
    ['ftp://api.bookourspace.com', /http or https/],
    ['https://user:pass@api.bookourspace.com', /credentials/],
    ['https://api.bookourspace.com/v1', /origin only/],
    ['https://api.bookourspace.com?x=1', /origin only/],
    ['https://obkfgxjzlscungkhbyvq.supabase.co', /not Supabase/],
  ];
  for (const [value, pattern] of cases) {
    assert.throws(() => resolveWebApiOrigin({ VITE_WEB_API_ORIGIN: value }), pattern, value);
  }
});

test('production builds require HTTPS except loopback', () => {
  assert.throws(
    () => resolveWebApiOrigin({ VITE_WEB_API_ORIGIN: 'http://api.bookourspace.com', PROD: true }),
    /must be HTTPS in a production build/,
  );
  assert.equal(
    resolveWebApiOrigin({ VITE_WEB_API_ORIGIN: 'http://localhost:3000', PROD: true }),
    'http://localhost:3000',
  );
});

test('only same-origin /api requests are rewritten', () => {
  const rewritten = routeWebApiRequest('/api/marketplace/listings?page=2', undefined, {
    origin: API,
    currentOrigin: CURRENT,
  });
  assert.equal(rewritten[0], `${API}/api/marketplace/listings?page=2`);

  for (const untouched of [
    '/assets/app.js',
    'https://cdn.example.com/api/x',
    'https://obkfgxjzlscungkhbyvq.supabase.co/auth/v1/token',
    '/apix/not-an-api',
  ]) {
    assert.deepEqual(routeWebApiRequest(untouched, undefined, { origin: API, currentOrigin: CURRENT }), [
      untouched,
      undefined,
    ]);
  }
});

test('exact /api is a valid API request', () => {
  assert.equal(isWebApiRequest('/api', CURRENT), true);
  assert.equal(isWebApiRequest('/api/', CURRENT), true);
  assert.equal(isWebApiRequest('/apiary', CURRENT), false);
});

test('request init is preserved', () => {
  const init = { method: 'POST', headers: { 'Content-Type': 'application/json' } };
  const [, routedInit] = routeWebApiRequest('/api/bookings', init, { origin: API, currentOrigin: CURRENT });
  assert.equal(routedInit, init);
});

test('the variable name is documented in one place', () => {
  assert.equal(WEB_API_ORIGIN_VAR, 'VITE_WEB_API_ORIGIN');
});
