import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import express from 'express';
import test from 'node:test';
import { registerAdvertisementApi } from '../src/server/advertisementApi.ts';
import { AdvertisementError } from '../src/server/advertisementValidation.ts';

const ADMIN = { id: '11111111-1111-4111-8111-111111111111', role: 'admin' };
const SUPER = { id: '22222222-2222-4222-8222-222222222222', role: 'super_admin' };
const CUSTOMER = { id: '44444444-4444-4444-8444-444444444444', role: 'customer' };
const CAMPAIGN = {
  id: '33333333-3333-4333-8333-333333333333',
  campaignName: 'Hyderabad PG spotlight',
  status: 'draft',
  revision: 1,
};

async function withApi(options) {
  const app = express();
  app.use(express.json());
  registerAdvertisementApi(app, {
    repository: options.repository,
    verifySession: options.verifySession,
    resolveActor: options.resolveActor,
  });
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  return {
    origin,
    async close() {
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

test('public ads fail closed when the advertisement store is missing', async () => {
  const api = await withApi({
    repository: null,
    verifySession: () => null,
    resolveActor: async () => null,
  });
  try {
    const response = await fetch(`${api.origin}/api/ads`);
    const body = await response.json();
    assert.equal(response.status, 503);
    assert.equal(body.error, 'AD_STORE_UNAVAILABLE');
    assert.equal(response.headers.get('cache-control'), 'no-store');
  } finally {
    await api.close();
  }
});

test('admin advertisement routes require a session and an admin actor', async () => {
  const api = await withApi({
    repository: {
      listAdmin: async () => [CAMPAIGN],
    },
    verifySession: (request) => {
      if (request.headers.authorization === 'Bearer admin') return { userId: ADMIN.id };
      if (request.headers.authorization === 'Bearer customer') return { userId: CUSTOMER.id };
      return null;
    },
    resolveActor: async (id) => (id === ADMIN.id ? ADMIN : null),
  });
  try {
    const anonymous = await fetch(`${api.origin}/api/admin/ads`);
    assert.equal(anonymous.status, 401);
    assert.equal((await anonymous.json()).error, 'UNAUTHORIZED_SESSION');

    const customer = await fetch(`${api.origin}/api/admin/ads`, {
      headers: { authorization: 'Bearer customer' },
    });
    assert.equal(customer.status, 403);
    assert.equal((await customer.json()).error, 'ADMIN_REQUIRED');

    const admin = await fetch(`${api.origin}/api/admin/ads`, {
      headers: { authorization: 'Bearer admin' },
    });
    assert.equal(admin.status, 200);
    const body = await admin.json();
    assert.equal(body.ok, true);
    assert.equal(body.campaigns.length, 1);
  } finally {
    await api.close();
  }
});

test('audit read and restore are Super Admin only at the API boundary', async () => {
  const transitions = [];
  const api = await withApi({
    repository: {
      listAudit: async () => [{ id: '1', campaignId: CAMPAIGN.id, action: 'create' }],
      transition: async (actor, id, action, expectedRevision) => {
        if ((action === 'archive' || action === 'restore') && actor.role !== 'super_admin') {
          throw new AdvertisementError('SUPER_ADMIN_REQUIRED', 403);
        }
        transitions.push({ actor, id, action, expectedRevision });
        return { ...CAMPAIGN, status: action === 'restore' ? 'draft' : 'archived', revision: 2 };
      },
    },
    verifySession: (request) => {
      if (request.headers.authorization === 'Bearer admin') return { userId: ADMIN.id };
      if (request.headers.authorization === 'Bearer super') return { userId: SUPER.id };
      return null;
    },
    resolveActor: async (id) => {
      if (id === ADMIN.id) return ADMIN;
      if (id === SUPER.id) return SUPER;
      return null;
    },
  });
  try {
    const adminAudit = await fetch(`${api.origin}/api/admin/ads/${CAMPAIGN.id}/audit`, {
      headers: { authorization: 'Bearer admin' },
    });
    assert.equal(adminAudit.status, 403);
    assert.equal((await adminAudit.json()).error, 'SUPER_ADMIN_REQUIRED');

    const superAudit = await fetch(`${api.origin}/api/admin/ads/${CAMPAIGN.id}/audit`, {
      headers: { authorization: 'Bearer super' },
    });
    assert.equal(superAudit.status, 200);

    const adminRestore = await fetch(`${api.origin}/api/admin/ads/${CAMPAIGN.id}/restore`, {
      method: 'POST',
      headers: { authorization: 'Bearer admin', 'content-type': 'application/json' },
      body: JSON.stringify({ expectedRevision: 1 }),
    });
    assert.equal(adminRestore.status, 403);
    assert.equal((await adminRestore.json()).error, 'SUPER_ADMIN_REQUIRED');

    const restore = await fetch(`${api.origin}/api/admin/ads/${CAMPAIGN.id}/restore`, {
      method: 'POST',
      headers: { authorization: 'Bearer super', 'content-type': 'application/json' },
      body: JSON.stringify({ expectedRevision: 1 }),
    });
    assert.equal(restore.status, 200);
    assert.equal((await restore.json()).campaign.status, 'draft');
    assert.equal(transitions[0].action, 'restore');
    assert.equal(transitions[0].actor.role, 'super_admin');
  } finally {
    await api.close();
  }
});

test('repository lifecycle errors keep their status codes', async () => {
  const api = await withApi({
    repository: {
      transition: async () => {
        throw new AdvertisementError('REVISION_CONFLICT', 409);
      },
    },
    verifySession: () => ({ userId: ADMIN.id }),
    resolveActor: async () => ADMIN,
  });
  try {
    const response = await fetch(`${api.origin}/api/admin/ads/${CAMPAIGN.id}/publish`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ expectedRevision: 9 }),
    });
    assert.equal(response.status, 409);
    assert.equal((await response.json()).error, 'REVISION_CONFLICT');
  } finally {
    await api.close();
  }
});
