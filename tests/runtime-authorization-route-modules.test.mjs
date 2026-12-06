import assert from 'node:assert/strict';
import express from 'express';
import test from 'node:test';
import { registerPlatformApi } from '../src/server/platformApi.ts';
import { registerProviderListingsApi } from '../src/server/providerListingsApi.ts';
import { registerBusinessApi } from '../src/server/businessApi.ts';
import { registerVenueBookingsApi } from '../src/server/venueBookingsApi.ts';

function routeHarness(register, path, method, dependencies) {
  const app = express();
  register(app, dependencies);
  const layer = app._router?.stack?.find(
    (entry) => entry.route?.path === path && entry.route?.methods?.[method.toLowerCase()],
  );
  assert.ok(layer, `registered ${method} ${path} route must exist`);
  const handler = layer.route.stack[0].handle;
  return async ({ actor, body = {}, params = {}, headers = {} } = {}) => {
    const req = {
      body,
      params,
      headers,
      get(name) { return headers[name.toLowerCase()] || headers[name] || ''; },
    };
    const response = {
      locals: {},
      statusCode: 200,
      body: undefined,
      status(code) { this.statusCode = code; return this; },
      json(value) { this.body = value; return this; },
    };
    const originalActor = dependencies.currentActor;
    dependencies.currentActor = actor || null;
    try {
      await handler(req, response, () => {});
    } finally {
      dependencies.currentActor = originalActor;
    }
    return response;
  };
}

const customer = {
  userId: 'customer-1', supabaseUserId: '00000000-0000-4000-8000-000000000001',
  email: 'customer@example.test', role: 'customer', authProvider: 'google',
};
const provider = {
  userId: 'provider-1', supabaseUserId: '00000000-0000-4000-8000-000000000002',
  email: 'provider@example.test', role: 'provider', authProvider: 'google',
};
const admin = {
  userId: 'admin-1', supabaseUserId: '00000000-0000-4000-8000-000000000003',
  email: 'admin@example.test', role: 'admin', authProvider: 'google',
};

function providerDependencies() {
  const calls = [];
  const dependencies = {
    currentActor: null,
    verifySession: () => dependencies.currentActor,
    repository: {
      async listForActor(actor) { calls.push(['listForActor', actor]); return []; },
      async create() { calls.push(['create']); return { created: true, listing: {} }; },
    },
  };
  return { dependencies, calls };
}

function platformDependencies() {
  const calls = [];
  const dependencies = {
    currentActor: null,
    verifySession: () => dependencies.currentActor,
    loadStore: () => ({ users: [] }),
    saveStore: () => true,
    signSession: () => 'local-test-token',
    hmacSecret: 'local-test-only',
    findBlockedUser: () => null,
    verifySuperAdmin: async () => ({ id: '00000000-0000-4000-8000-000000000003', email: 'admin@example.test' }),
    manageUserAccess: async (...args) => { calls.push(args); return { id: args[1], role: 'admin', account_status: 'active', verified: true }; },
    env: { NODE_ENV: 'test', BOS_LISTINGS_DATABASE_URL: '' },
  };
  return { dependencies, calls };
}

test('real provider-listings route handler denies an unauthenticated request', async () => {
  const { dependencies, calls } = providerDependencies();
  const invoke = routeHarness(registerProviderListingsApi, '/api/provider/listings', 'GET', dependencies);
  const response = await invoke();
  assert.equal(response.statusCode, 401);
  assert.equal(response.body.error, 'UNAUTHORIZED_SESSION');
  assert.equal(calls.length, 0);
});

test('real provider-listings route handler denies a customer before repository access', async () => {
  const { dependencies, calls } = providerDependencies();
  const invoke = routeHarness(registerProviderListingsApi, '/api/provider/listings', 'GET', dependencies);
  const response = await invoke({ actor: customer });
  assert.equal(response.statusCode, 403);
  assert.equal(response.body.error, 'FORBIDDEN_PROVIDER_ROLE_REQUIRED');
  assert.equal(calls.length, 0);
});

test('real provider-listings route handler preserves an authorized provider request', async () => {
  const { dependencies, calls } = providerDependencies();
  const invoke = routeHarness(registerProviderListingsApi, '/api/provider/listings', 'GET', dependencies);
  const response = await invoke({ actor: provider });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, { ok: true, listings: [], source: 'postgres' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'listForActor');
});

test('real super-admin route handler denies customer role and does not call management dependency', async () => {
  const { dependencies, calls } = platformDependencies();
  const invoke = routeHarness(registerPlatformApi, '/api/super-admin/users/action', 'POST', dependencies);
  const response = await invoke({
    actor: { ...customer, scope: 'super_admin' },
    body: { userId: '00000000-0000-4000-8000-000000000009', action: 'promote', reason: 'security test' },
  });
  assert.equal(response.statusCode, 403);
  assert.equal(response.body.error, 'FORBIDDEN_ROLE');
  assert.equal(calls.length, 0);
});

test('real super-admin route handler rejects a revoked scope before account mutation', async () => {
  const { dependencies, calls } = platformDependencies();
  const invoke = routeHarness(registerPlatformApi, '/api/super-admin/users/action', 'POST', dependencies);
  const response = await invoke({
    actor: { ...provider, scope: 'super_admin' },
    body: { userId: '00000000-0000-4000-8000-000000000009', action: 'suspend', reason: 'security test' },
  });
  assert.equal(response.statusCode, 403);
  assert.equal(response.body.error, 'FORBIDDEN_ROLE');
  assert.equal(calls.length, 0);
});

test('real business route handler denies an unauthenticated business request before the pool', async () => {
  const calls = [];
  const dependencies = {
    currentActor: null,
    verifySession: () => dependencies.currentActor,
    pool: { query: async (...args) => { calls.push(args); return { rows: [] }; } },
  };
  const invoke = routeHarness(registerBusinessApi, '/api/businesses/:id', 'GET', dependencies);
  const response = await invoke({ params: { id: 'business-b' } });
  assert.equal(response.statusCode, 401);
  assert.equal(response.body.error, 'UNAUTHORIZED_SESSION');
  assert.equal(calls.length, 0);
});

test('real business route handler rejects a non-Google actor before the pool', async () => {
  const calls = [];
  const dependencies = {
    currentActor: null,
    verifySession: () => dependencies.currentActor,
    pool: { query: async (...args) => { calls.push(args); return { rows: [] }; } },
  };
  const invoke = routeHarness(registerBusinessApi, '/api/businesses/:id', 'GET', dependencies);
  const response = await invoke({
    actor: { ...customer, authProvider: 'password' },
    params: { id: 'business-b' },
  });
  assert.equal(response.statusCode, 403);
  assert.equal(response.body.error, 'VERIFIED_GOOGLE_IDENTITY_REQUIRED');
  assert.equal(calls.length, 0);
});

test('real venue admin route denies a customer before repository access', async () => {
  const calls = [];
  const dependencies = {
    currentActor: null,
    verifySession: () => dependencies.currentActor,
    repository: {
      async listCategories(...args) { calls.push(args); return []; },
    },
    env: { NODE_ENV: 'test', BOS_VENUE_PAYMENT_SANDBOX: '0' },
  };
  const invoke = routeHarness(registerVenueBookingsApi, '/api/admin/venues/categories', 'GET', dependencies);
  const response = await invoke({ actor: customer });
  assert.equal(response.statusCode, 403);
  assert.equal(response.body.error, 'ADMIN_REQUIRED');
  assert.equal(calls.length, 0);
});

test('real venue booking route preserves an authorized customer operation', async () => {
  const calls = [];
  const dependencies = {
    currentActor: null,
    verifySession: () => dependencies.currentActor,
    repository: {
      async createBooking(actor, body) { calls.push([actor, body]); return { id: 'booking-1', idempotent: false }; },
    },
    env: { NODE_ENV: 'test', BOS_VENUE_PAYMENT_SANDBOX: '0' },
  };
  const invoke = routeHarness(registerVenueBookingsApi, '/api/venue-bookings', 'POST', dependencies);
  const response = await invoke({ actor: customer, body: { paymentMode: 'pay_at_venue', listingId: 'venue-1' } });
  assert.equal(response.statusCode, 201);
  assert.deepEqual(response.body, { ok: true, booking: { id: 'booking-1', idempotent: false }, source: 'postgres' });
  assert.equal(calls.length, 1);
});
