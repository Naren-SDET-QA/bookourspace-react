import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  createHttpsRedirectMiddleware,
  httpsOrigin,
} from '../src/server/httpsRedirect.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function makeReq({ secure = false, proto, reqPath = '/api/listings', originalUrl = '/api/listings?page=2' } = {}) {
  const headers = {};
  if (proto !== undefined) headers['x-forwarded-proto'] = proto;
  return { secure, headers, path: reqPath, originalUrl, url: originalUrl };
}

function makeRes() {
  const out = { statusCode: 200, headers: {}, body: null, ended: false };
  return {
    out,
    status(code) {
      out.statusCode = code;
      return this;
    },
    setHeader(name, value) {
      out.headers[String(name).toLowerCase()] = value;
      return this;
    },
    json(body) {
      out.body = body;
      out.ended = true;
      return this;
    },
    end() {
      out.ended = true;
      return this;
    },
  };
}

function run(options, reqOptions) {
  const middleware = createHttpsRedirectMiddleware(options);
  const req = makeReq(reqOptions);
  const res = makeRes();
  let nextCalled = false;
  middleware(req, res, () => {
    nextCalled = true;
  });
  return { nextCalled, res: res.out };
}

const PROD = { nodeEnv: 'production', appUrl: 'https://app.example.com' };

test('disabled outside production (no redirect in tests/dev)', () => {
  const { nextCalled, res } = run({ nodeEnv: 'test', appUrl: 'https://app.example.com' }, { proto: 'http' });
  assert.equal(nextCalled, true);
  assert.equal(res.statusCode, 200);
});

test('already secure requests pass through', () => {
  const { nextCalled } = run(PROD, { secure: true, proto: 'http' });
  assert.equal(nextCalled, true);
});

test('explicit plaintext downgrade is redirected to the canonical HTTPS origin', () => {
  const { nextCalled, res } = run(PROD, { proto: 'http' });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 308);
  assert.equal(res.headers.location, 'https://app.example.com/api/listings?page=2');
});

test('forwarded proto lists use the first value and case-insensitively match https', () => {
  assert.equal(run(PROD, { proto: 'https,http' }).nextCalled, true);
  assert.equal(run(PROD, { proto: 'HTTPS' }).nextCalled, true);
});

test('requests without a proxy scheme header are not redirected', () => {
  assert.equal(run(PROD, {}).nextCalled, true);
});

test('health probes are exempt so plaintext liveness checks still work', () => {
  for (const probe of ['/health/live', '/api/health', '/api/ready']) {
    assert.equal(
      run(PROD, { proto: 'http', reqPath: probe, originalUrl: probe }).nextCalled,
      true,
      `${probe} must not be redirected`,
    );
  }
});

test('plaintext is refused when the canonical HTTPS origin is unusable', () => {
  for (const appUrl of ['', 'http://app.example.com', 'not a url', 'https://user:pass@app.example.com']) {
    const { nextCalled, res } = run({ nodeEnv: 'production', appUrl }, { proto: 'http' });
    assert.equal(nextCalled, false, `must refuse when APP_URL=${JSON.stringify(appUrl)}`);
    assert.equal(res.statusCode, 500);
    assert.equal(res.body?.error, 'HTTPS_REDIRECT_UNAVAILABLE');
  }
});

test('httpsOrigin only accepts a canonical HTTPS origin', () => {
  assert.equal(httpsOrigin('https://app.example.com'), 'https://app.example.com');
  assert.equal(httpsOrigin('https://app.example.com/'), 'https://app.example.com');
  assert.equal(httpsOrigin('https://app.example.com/base'), null);
  assert.equal(httpsOrigin('http://app.example.com'), null);
  assert.equal(httpsOrigin(undefined), null);
  assert.equal(httpsOrigin('https://u:p@app.example.com'), null);
});

test('the production server wires the redirect middleware before routing', () => {
  const server = readFileSync(path.join(ROOT, 'server.ts'), 'utf8');
  assert.match(server, /import \{ createHttpsRedirectMiddleware \} from '\.\/src\/server\/httpsRedirect'/);
  const wire = server.indexOf('app.use(createHttpsRedirectMiddleware());');
  const firstRoute = server.indexOf('app.get(');
  assert.ok(wire > 0, 'server must mount the HTTPS redirect middleware');
  assert.ok(firstRoute === -1 || wire < firstRoute, 'redirect must be mounted before routes');
});
