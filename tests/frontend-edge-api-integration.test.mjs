import assert from 'node:assert/strict';
import test from 'node:test';

if (typeof globalThis.window === 'undefined' || typeof globalThis.window.addEventListener !== 'function') {
  const target = new EventTarget();
  globalThis.window = target;
}
if (!globalThis.localStorage) {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
  };
}
if (!globalThis.window.localStorage) globalThis.window.localStorage = globalThis.localStorage;
import { edgeApiErrorMessage, isUnauthorizedCode, noteUnauthorizedResponse, SESSION_EXPIRED_EVENT } from '../src/lib/apiClient.ts';
import { EDGE_FRONTEND_BACKEND_DEPENDENCIES } from '../src/lib/edgeFrontendContracts.ts';
import { normalizePgRoomType, pgErrorMessage, PgBookingClientError } from '../src/lib/pgBookingClient.ts';
import { ServiceCatalogApiError, serviceCatalogErrorMessage } from '../src/lib/serviceCatalogClient.ts';
import { ServiceBookingApiError, serviceBookingErrorMessage } from '../src/lib/servicesBookingClient.ts';
import { fetchPublicAds } from '../src/lib/advertisementClient.ts';
import { fetchStayQuote } from '../src/lib/stayCheckoutClient.ts';

test('edgeApiErrorMessage maps unauthorized, forbidden, missing-route and server failures', () => {
  assert.match(edgeApiErrorMessage({ code: 'AUTH_REQUIRED', status: 401 }), /session has expired/i);
  assert.match(edgeApiErrorMessage({ code: 'FORBIDDEN_ROLE', status: 403 }), /not allowed/i);
  assert.match(edgeApiErrorMessage({ code: 'ROUTE_NOT_FOUND', status: 404 }), /not available on the current API/i);
  assert.match(edgeApiErrorMessage({ status: 500 }), /temporarily unavailable/i);
  assert.equal(isUnauthorizedCode('AUTH_REQUIRED', 200), true);
  assert.equal(isUnauthorizedCode('OK', 401), true);
  assert.equal(isUnauthorizedCode('OK', 403), false);
});

test('noteUnauthorizedResponse notifies only when a bearer token was rejected', () => {
  const events = [];
  window.addEventListener(SESSION_EXPIRED_EVENT, (event) => events.push(event.detail));
  noteUnauthorizedResponse(401, 'AUTH_REQUIRED', false);
  assert.equal(events.length, 0);
  noteUnauthorizedResponse(401, 'AUTH_REQUIRED', true);
  assert.equal(events.length, 1);
  assert.equal(events[0].code, 'AUTH_REQUIRED');
});

test('PG public inventory normalizes missing bed identifiers to an empty list', () => {
  const room = normalizePgRoomType({
    roomTypeId: 'rt-1',
    name: 'Shared',
    occupancyPerBed: 1,
    monthlyRentPaise: 800000,
    securityDepositPaise: 800000,
    totalBeds: 4,
    availableBeds: 2,
    amenities: ['wifi'],
  });
  assert.deepEqual(room.beds, []);
  assert.equal(room.availableBeds, 2);
  assert.equal(room.totalBeds, 4);
  assert.match(pgErrorMessage(new PgBookingClientError('AUTH_REQUIRED', 401)), /session has expired/i);
  assert.match(pgErrorMessage(new PgBookingClientError('HTTP_404', 404)), /not available on the current API/i);
});

test('service catalog and booking clients map Edge auth and validation codes', () => {
  assert.match(serviceCatalogErrorMessage(new ServiceCatalogApiError('SERVICE_CATALOG_INVALID_LICENSE_NUMBER', 400)), /licence number/i);
  assert.match(serviceCatalogErrorMessage(new ServiceCatalogApiError('ACTIVE_PROVIDER_REQUIRED', 403)), /provider account/i);
  assert.match(serviceCatalogErrorMessage(new ServiceCatalogApiError('UNAUTHORIZED_SESSION', 401)), /Sign in with Google/i);
  assert.match(serviceBookingErrorMessage(new ServiceBookingApiError('HTTP_404', 404)), /not available on the current API/i);
  assert.match(serviceBookingErrorMessage(new ServiceBookingApiError('AUTH_REQUIRED', 401)), /session has expired/i);
});

test('public ads treat missing Edge ads routes as an empty campaign list', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: false, error: 'ROUTE_NOT_FOUND' }), {
    status: 404,
    headers: { 'content-type': 'application/json' },
  });
  try {
    assert.deepEqual(await fetchPublicAds('pg'), []);
  } finally {
    globalThis.fetch = original;
  }
});

test('stay quote 401 returns a session-expiry failure instead of a generic HTTP code', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: false, error: 'AUTH_REQUIRED' }), {
    status: 401,
    headers: { 'content-type': 'application/json' },
  });
  try {
    const result = await fetchStayQuote({
      listingId: 'stay-1',
      roomTypeId: 'room-1',
      checkIn: '2027-01-10',
      checkOut: '2027-01-12',
    });
    assert.equal(result.ok, false);
    assert.equal(result.error, 'AUTH_REQUIRED');
    assert.match(String(result.message), /session has expired/i);
  } finally {
    globalThis.fetch = original;
  }
});

test('backend-dependency handoff lists the stay-host mutations still missing on Edge', () => {
  const keys = EDGE_FRONTEND_BACKEND_DEPENDENCIES.map((item) => `${item.method} ${item.path}`);
  assert.ok(keys.includes('PUT /api/stays/host/properties'));
  assert.ok(keys.includes('POST /api/stays/host/bookings/:bookingId/action'));
  assert.ok(keys.includes('POST /api/services/bookings'));
  assert.ok(keys.includes('GET /api/provider/listings'));
  assert.equal(keys.includes('GET /api/payments/intents/:intentId'), false);
  for (const item of EDGE_FRONTEND_BACKEND_DEPENDENCIES) {
    assert.ok(item.expected.length > 20);
    assert.ok(item.consumer.length > 3);
  }
});
