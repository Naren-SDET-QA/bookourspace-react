import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import express from 'express';

import {
  CONTENT_SECURITY_POLICY,
  PERMISSIONS_POLICY,
  STRICT_TRANSPORT_SECURITY,
  createSecurityHeadersMiddleware,
  requestIsHttps,
} from '../src/server/securityHeaders.ts';

function makeReq({ secure = false, proto } = {}) {
  const headers = {};
  if (proto !== undefined) headers['x-forwarded-proto'] = proto;
  return { secure, headers, protocol: secure ? 'https' : 'http' };
}

function makeRes() {
  const headers = {};
  return {
    headers,
    setHeader(name, value) {
      headers[String(name).toLowerCase()] = String(value);
    },
  };
}

function run(options, reqOptions) {
  const middleware = createSecurityHeadersMiddleware(options);
  const req = makeReq(reqOptions);
  const res = makeRes();
  let nextCalled = false;
  middleware(req, res, () => {
    nextCalled = true;
  });
  return { nextCalled, headers: res.headers };
}

const BASELINE = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'SAMEORIGIN',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': PERMISSIONS_POLICY,
  'content-security-policy': CONTENT_SECURITY_POLICY,
  'x-dns-prefetch-control': 'off',
};

test('every response gets the baseline header set and calls next', () => {
  const { nextCalled, headers } = run({ nodeEnv: 'development' }, {});
  assert.equal(nextCalled, true);
  for (const [name, value] of Object.entries(BASELINE)) {
    assert.equal(headers[name], value, name);
  }
});

test('Permissions-Policy allows camera and microphone for self (live app features)', () => {
  // The web app opens the camera for the host QR scanner and the microphone for
  // Web Speech. `camera=()` / `microphone=()` would block both for every origin,
  // including self, so the allowlist must be `self`, not empty.
  for (const feature of ['camera', 'microphone', 'geolocation']) {
    assert.match(PERMISSIONS_POLICY, new RegExp(`${feature}=\\(self\\)`), feature);
    assert.doesNotMatch(PERMISSIONS_POLICY, new RegExp(`${feature}=\\(\\)`), feature);
  }
});

test('HSTS is not sent outside production even over HTTPS', () => {
  const { headers } = run({ nodeEnv: 'development' }, { secure: true });
  assert.equal(headers['strict-transport-security'], undefined);
});

test('HSTS is not sent on a plaintext production request', () => {
  const { headers } = run({ nodeEnv: 'production' }, {});
  assert.equal(headers['strict-transport-security'], undefined);
});

test('HSTS is sent on a secure production request', () => {
  const { headers } = run({ nodeEnv: 'production' }, { secure: true });
  assert.equal(headers['strict-transport-security'], STRICT_TRANSPORT_SECURITY);
});

test('HSTS trusts a proxy https scheme in any case, using the first value', () => {
  assert.equal(run({ nodeEnv: 'production' }, { proto: 'https' }).headers['strict-transport-security'], STRICT_TRANSPORT_SECURITY);
  assert.equal(run({ nodeEnv: 'production' }, { proto: 'HTTPS' }).headers['strict-transport-security'], STRICT_TRANSPORT_SECURITY);
  assert.equal(run({ nodeEnv: 'production' }, { proto: 'https, http' }).headers['strict-transport-security'], STRICT_TRANSPORT_SECURITY);
  // A downgrade chain starts with http: no HSTS, the redirect middleware owns it.
  assert.equal(run({ nodeEnv: 'production' }, { proto: 'http, https' }).headers['strict-transport-security'], undefined);
});

test('requestIsHttps ignores a missing or empty proxy header', () => {
  assert.equal(requestIsHttps({ secure: false, headers: {} }), false);
  assert.equal(requestIsHttps({ secure: false, headers: { 'x-forwarded-proto': '' } }), false);
  assert.equal(requestIsHttps({ secure: false, headers: { 'x-forwarded-proto': ['https'] } }), true);
});

function listen(app) {
  return new Promise((resolve) => {
    const server = createServer(app);
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, origin: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

test('headers cover routed responses, 404s and error responses', async () => {
  const app = express();
  app.use(createSecurityHeadersMiddleware({ nodeEnv: 'production' }));
  app.get('/ok', (_req, res) => res.json({ ok: true }));
  app.get('/boom', () => {
    throw new Error('boom');
  });
  app.use((_req, res) => res.status(404).json({ ok: false }));
  app.use((_error, _req, res, _next) => res.status(500).json({ ok: false, error: 'INTERNAL_ERROR' }));

  const { server, origin } = await listen(app);
  try {
    const cases = [
      ['/ok', 200],
      ['/missing', 404],
      ['/boom', 500],
    ];
    for (const [path, status] of cases) {
      const response = await fetch(`${origin}${path}`);
      assert.equal(response.status, status, path);
      for (const [name, value] of Object.entries(BASELINE)) {
        assert.equal(response.headers.get(name), value, `${path} ${name}`);
      }
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
