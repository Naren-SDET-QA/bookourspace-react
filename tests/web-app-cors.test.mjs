import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  createNativeAppCorsMiddleware,
  parseNativeAppOrigins,
  parseWebAppOrigins,
} from '../src/server/nativeAppCors.ts';

function runPreflight(middleware, origin) {
  const headers = {};
  const calls = { next: 0, status: null, ended: false };
  const req = { path: '/api/bookings', method: 'OPTIONS', get: (name) => (name === 'origin' ? origin : undefined) };
  const res = {
    vary: () => {},
    setHeader: (name, value) => { headers[name] = value; },
    status(code) { calls.status = code; return this; },
    end() { calls.ended = true; return this; },
  };
  middleware(req, res, () => { calls.next += 1; });
  return { headers, calls };
}

test('no web origin is trusted by default', () => {
  assert.deepEqual([...parseWebAppOrigins(undefined)], []);
  assert.deepEqual([...parseWebAppOrigins('')], []);
  const { calls } = runPreflight(createNativeAppCorsMiddleware(), 'https://bookourspace.com');
  assert.equal(calls.status, 403, 'an unlisted browser origin must be rejected on preflight');
});

test('only exact HTTPS origins (or loopback) are accepted', () => {
  assert.deepEqual([...parseWebAppOrigins('https://bookourspace.com')], ['https://bookourspace.com']);
  assert.deepEqual([...parseWebAppOrigins('http://localhost:5173')], ['http://localhost:5173']);
  for (const rejected of [
    'https://bookourspace.com/',
    'https://bookourspace.com/app',
    'https://user:pass@bookourspace.com',
    'http://bookourspace.com',
    '*',
    'bookourspace.com',
    'https://bookourspace.com?x=1',
  ]) {
    assert.deepEqual([...parseWebAppOrigins(rejected)], [], rejected);
  }
});

test('an explicitly allowed web origin receives CORS headers', () => {
  const middleware = createNativeAppCorsMiddleware(new Set(), parseWebAppOrigins('https://bookourspace.com'));
  const { headers, calls } = runPreflight(middleware, 'https://bookourspace.com');
  assert.equal(calls.status, 204);
  assert.equal(calls.ended, true);
  assert.equal(headers['Access-Control-Allow-Origin'], 'https://bookourspace.com');
  assert.equal(headers['Access-Control-Allow-Credentials'], 'true');
  assert.match(headers['Access-Control-Allow-Methods'], /POST/);
  assert.match(headers['Access-Control-Allow-Headers'], /Authorization/);
});

test('native defaults stay intact and are not broadened by web parsing', () => {
  assert.deepEqual([...parseNativeAppOrigins(undefined)], ['capacitor://localhost', 'https://localhost']);
  const middleware = createNativeAppCorsMiddleware(
    parseNativeAppOrigins(undefined),
    parseWebAppOrigins('https://bookourspace.com'),
  );
  const allowedNative = runPreflight(middleware, 'capacitor://localhost');
  assert.equal(allowedNative.calls.status, 204);
  const otherOrigin = runPreflight(middleware, 'https://evil.example');
  assert.equal(otherOrigin.calls.status, 403);
});

test('non-API paths are never touched by the middleware', () => {
  const middleware = createNativeAppCorsMiddleware(new Set(), parseWebAppOrigins('https://bookourspace.com'));
  const calls = { next: 0 };
  const req = { path: '/assets/app.js', method: 'OPTIONS', get: () => 'https://bookourspace.com' };
  middleware(req, { vary() {}, setHeader() {}, status() { return this; }, end() {} }, () => { calls.next += 1; });
  assert.equal(calls.next, 1);
});


test('native CORS middleware is registered before the liveness/readiness routes', () => {
  const source = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const corsAt = source.indexOf('createNativeAppCorsMiddleware(');
  const liveAt = source.indexOf("app.get(['/health/live'");
  const healthAt = source.indexOf("app.get(['/api/health'");
  assert.ok(corsAt > 0 && liveAt > 0 && healthAt > 0, 'expected CORS and health registrations');
  assert.ok(corsAt < liveAt && corsAt < healthAt, 'CORS must wrap /health/live and /api/health for native clients');
});
