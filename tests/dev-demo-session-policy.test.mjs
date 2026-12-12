import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, test } from 'node:test';
import express from 'express';
import { registerDevDemoSessionApi } from '../src/server/devDemoSessionApi.ts';

/**
 * The demo-session route is developer-only. It must be disabled outside
 * development/test and must not be reachable through a same-host reverse proxy
 * that makes a remote request look loopback.
 */

const DSN = 'postgresql://postgres@127.0.0.1:1/postgres?sslmode=require';
let server;
let baseUrl;

function mount(env) {
  const app = express();
  app.use(express.json());
  registerDevDemoSessionApi(app, {
    signSession: () => 'unused-test-token',
    env: {
      BOS_LISTINGS_DATABASE_URL: DSN,
      VITE_ENABLE_DEMO_DATA: 'true',
      ...env,
    },
  });
  return new Promise((resolve) => {
    const instance = createServer(app);
    instance.listen(0, '127.0.0.1', () => {
      server = instance;
      baseUrl = `http://127.0.0.1:${instance.address().port}`;
      resolve();
    });
  });
}

async function close() {
  if (!server) return;
  await new Promise((resolve) => server.close(resolve));
  server = undefined;
}

after(close);

async function post(headers = {}) {
  return fetch(`${baseUrl}/api/dev/demo-session`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify({ role: 'guest' }),
  });
}

test('the demo session is unavailable in staging, production and when unconfigured', async () => {
  for (const env of [
    { NODE_ENV: 'staging' },
    { NODE_ENV: 'production' },
    { NODE_ENV: 'development', VITE_ENABLE_DEMO_DATA: 'false' },
  ]) {
    await close();
    await mount(env);
    const response = await post();
    assert.equal(response.status, 404, JSON.stringify(env));
    assert.equal((await response.json()).error, 'NOT_FOUND');
  }
});

test('a proxied request cannot obtain a demo session', async () => {
  await close();
  await mount({ NODE_ENV: 'development' });
  const response = await post({ 'x-forwarded-for': '203.0.113.9' });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, 'LOCAL_DEV_LOOPBACK_ONLY');
});
