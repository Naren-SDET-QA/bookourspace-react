import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import express from 'express';
import { assetHasExtension, cacheControlFor, staticCompression } from '../src/server/staticAssets.ts';
import { apiRouteNotFound } from '../src/server/apiRouteNotFound.ts';

const root = mkdtempSync(path.join(tmpdir(), 'bos-static-compression-'));
// Simpler: just use a string we can control
const bigJsContent = 'const x = 1;\n'.repeat(2000);

mkdirSync(path.join(root, 'assets'), { recursive: true });
writeFileSync(path.join(root, 'assets', 'index-CGDkRxoO.js'), bigJsContent);
writeFileSync(path.join(root, 'assets', 'tiny-ABCDEF12.js'), 'export const x = 1;\n');
writeFileSync(path.join(root, 'assets', 'photo-ABCDEF12.png'), Buffer.alloc(4000, 7));
writeFileSync(path.join(root, 'index.html'), '<!doctype html><title>app</title>');

let server;
let baseUrl;

before(async () => {
  const app = express();
  app.get('/api/known', (_req, res) => res.json({ ok: true }));
  // Mirrors the production chain in server.ts: compression, the API 404 guard,
  // static files, then the SPA fallback that distinguishes routes from assets.
  app.use(staticCompression(root));
  app.use('/api', apiRouteNotFound);
  app.use(express.static(root, { index: false }));
  app.get('*', (req, res) => {
    if (assetHasExtension(req.path)) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(404).type('text/plain').send('Not found');
      return;
    }
    res.setHeader('Cache-Control', 'no-cache');
    res.status(200).type('html').send('<!doctype html><title>app</title>');
  });
  server = createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

async function request(pathname, headers = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, { headers });
  return {
    status: response.status,
    headers: response.headers,
    bytes: Buffer.from(await response.arrayBuffer()),
  };
}

/** L-1: Initial 200 response with ETag. */
test('a hashed JavaScript asset is gzipped, immutable and decodes to the file', async () => {
  const response = await request('/assets/index-CGDkRxoO.js', { 'accept-encoding': 'gzip' });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-encoding'), 'gzip');
  assert.equal(response.headers.get('vary'), 'Accept-Encoding');
  assert.equal(response.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.match(response.headers.get('content-type') ?? '', /javascript/);
  const wireLength = Number(response.headers.get('content-length'));
  assert.ok(
    wireLength > 0 && wireLength < Buffer.byteLength(bigJsContent) / 2,
    `gzip should shrink the payload (wire ${wireLength} of ${Buffer.byteLength(bigJsContent)})`,
  );
  assert.equal(response.bytes.toString('utf8'), bigJsContent);
});

test('a client that does not accept gzip receives the file unchanged', async () => {
  const response = await request('/assets/index-CGDkRxoO.js', { 'accept-encoding': 'identity' });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-encoding'), null);
  assert.equal(Number(response.headers.get('content-length')), Buffer.byteLength(bigJsContent));
  assert.equal(response.bytes.toString('utf8'), bigJsContent);
});

test('files under 1 KB and already-compressed formats are not gzipped', async () => {
  const small = await request('/assets/tiny-ABCDEF12.js', { 'accept-encoding': 'gzip' });
  assert.equal(small.headers.get('content-encoding'), null);
  assert.equal(small.bytes.toString('utf8'), 'export const x = 1;\n');

  const image = await request('/assets/photo-ABCDEF12.png', { 'accept-encoding': 'gzip' });
  assert.equal(image.headers.get('content-encoding'), null);
  assert.equal(image.bytes.length, 4000);
});

test('HEAD reports the compressed length without a body', async () => {
  const response = await fetch(`${baseUrl}/assets/index-CGDkRxoO.js`, {
    method: 'HEAD',
    headers: { 'accept-encoding': 'gzip' },
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-encoding'), 'gzip');
  assert.ok(Number(response.headers.get('content-length')) > 0);
  assert.equal((await response.arrayBuffer()).byteLength, 0);
});

test('path traversal outside the build root is refused by the static layer', async () => {
  const response = await request('/../package.json', { 'accept-encoding': 'gzip' });
  assert.equal(response.headers.get('content-encoding'), null);
  assert.ok(!response.bytes.toString('utf8').includes('bookourspace-aistudio'), 'must not serve repo files');
  const encoded = await request('/..%2fpackage.json', { 'accept-encoding': 'gzip' });
  assert.ok(!encoded.bytes.toString('utf8').includes('bookourspace-aistudio'));
});

test('cache policy is identical for compressed and uncompressed paths', () => {
  assert.equal(cacheControlFor('index.html'), 'no-cache');
  assert.equal(cacheControlFor('manifest.webmanifest'), 'public, max-age=86400, stale-while-revalidate=604800');
  assert.equal(cacheControlFor(path.join('assets', 'app-1234abcd.js')), 'public, max-age=31536000, immutable');
  assert.equal(cacheControlFor('assets/index-CGDkRxoO.js'), 'public, max-age=31536000, immutable');
});

/** L-1: 304 Not Modified / Conditional GET tests. */

/** Initial 200 response includes a strong, quoted ETag. */
test('initial 200 response includes a strong ETag header', async () => {
  const response = await request('/assets/index-CGDkRxoO.js', { 'accept-encoding': 'gzip' });
  assert.equal(response.status, 200);
  const etag = response.headers.get('etag');
  assert.ok(etag, 'ETag header must be present');
  assert.match(etag, /^"[A-Za-z0-9_-]+-gzip"$/, 'ETag must be a strong quoted gzip tag');
});

/** Matching If-None-Match returns 304 without a body and keeps cache headers. */
test('matching If-None-Match returns 304 with cache and vary headers', async () => {
  const first = await request('/assets/index-CGDkRxoO.js', { 'accept-encoding': 'gzip' });
  const etag = first.headers.get('etag');
  assert.ok(etag, 'First response must have ETag');

  const response = await fetch(`${baseUrl}/assets/index-CGDkRxoO.js`, {
    method: 'GET',
    headers: { 'accept-encoding': 'gzip', 'if-none-match': etag },
  });
  assert.equal(response.status, 304, 'Matching If-None-Match must return 304');
  assert.equal((await response.arrayBuffer()).byteLength, 0, '304 response must have empty body');
  assert.equal(response.headers.get('etag'), etag, '304 must repeat the validator');
  assert.equal(response.headers.get('vary'), 'Accept-Encoding');
  assert.equal(response.headers.get('cache-control'), 'public, max-age=31536000, immutable');
});

/** Non-matching If-None-Match returns 200 with new body. */
test('non-matching If-None-Match returns 200 with new body', async () => {
  const response = await fetch(`${baseUrl}/assets/index-CGDkRxoO.js`, {
    method: 'GET',
    headers: { 'accept-encoding': 'gzip', 'if-none-match': 'W/"nonexistent-999999"' },
  });
  assert.equal(response.status, 200, 'Non-matching If-None-Match must return 200');
  assert.ok(response.headers.get('etag'), '200 response must include ETag');
  const body = await response.arrayBuffer();
  assert.ok(body.byteLength > 0, '200 response must have a body');
});

/** Wildcard * in If-None-Match matches any existing representation. */
test('wildcard * in If-None-Match returns 304', async () => {
  const response = await fetch(`${baseUrl}/assets/index-CGDkRxoO.js`, {
    method: 'GET',
    headers: { 'accept-encoding': 'gzip', 'if-none-match': '*' },
  });
  assert.equal(response.status, 304, 'Wildcard must match any current representation');
  assert.equal((await response.arrayBuffer()).byteLength, 0);
});

/** If-None-Match uses weak comparison for list members. */
test('If-None-Match compares validators weakly across W/ prefixes', async () => {
  const first = await request('/assets/index-CGDkRxoO.js', { 'accept-encoding': 'gzip' });
  const etag = first.headers.get('etag');
  assert.ok(etag, 'First response must have ETag');

  const weakCopy = await fetch(`${baseUrl}/assets/index-CGDkRxoO.js`, {
    method: 'GET',
    headers: { 'accept-encoding': 'gzip', 'if-none-match': `W/${etag}` },
  });
  assert.equal(weakCopy.status, 304, 'W/-prefixed copy of the strong tag must match');

  const strongCopy = await fetch(`${baseUrl}/assets/index-CGDkRxoO.js`, {
    method: 'GET',
    headers: { 'accept-encoding': 'gzip', 'if-none-match': etag },
  });
  assert.equal(strongCopy.status, 304, 'Exact strong tag must match');
});

/** A matching tag anywhere in a comma-separated list returns 304. */
test('comma-separated If-None-Match list matches any member', async () => {
  const first = await request('/assets/index-CGDkRxoO.js', { 'accept-encoding': 'gzip' });
  const etag = first.headers.get('etag');
  assert.ok(etag, 'First response must have ETag');

  const response = await fetch(`${baseUrl}/assets/index-CGDkRxoO.js`, {
    method: 'GET',
    headers: { 'accept-encoding': 'gzip', 'if-none-match': `"other-tag", W/"stale", ${etag}` },
  });
  assert.equal(response.status, 304, 'Any matching list member must produce 304');
});

/** ETag must follow content, not mtime: a rewrite that preserves the mtime and
 * the byte length still changes the validator and the served bytes. */
test('ETag changes when content changes even with the mtime preserved', async () => {
  const assetPath = path.join(root, 'assets', 'revalidate-ABCDEF12.js');
  const before = 'const version = "one";\n'.repeat(100);
  const after = 'const version = "two";\n'.repeat(100);
  assert.equal(Buffer.byteLength(before), Buffer.byteLength(after));
  writeFileSync(assetPath, before);
  const originalTimes = statSync(assetPath);

  const first = await request('/assets/revalidate-ABCDEF12.js', { 'accept-encoding': 'gzip' });
  assert.equal(first.status, 200);
  const firstEtag = first.headers.get('etag');
  assert.ok(firstEtag);

  writeFileSync(assetPath, after);
  utimesSync(assetPath, originalTimes.atime, originalTimes.mtime);

  const second = await request('/assets/revalidate-ABCDEF12.js', { 'accept-encoding': 'gzip' });
  assert.equal(second.status, 200);
  assert.notEqual(second.headers.get('etag'), firstEtag, 'content change must change the ETag');
  assert.equal(second.bytes.toString('utf8'), after, 'the new content must be served');

  const stale = await fetch(`${baseUrl}/assets/revalidate-ABCDEF12.js`, {
    method: 'GET',
    headers: { 'accept-encoding': 'gzip', 'if-none-match': firstEtag },
  });
  assert.equal(stale.status, 200, 'the old validator must not revalidate new content');

  const fresh = await fetch(`${baseUrl}/assets/revalidate-ABCDEF12.js`, {
    method: 'GET',
    headers: { 'accept-encoding': 'gzip', 'if-none-match': second.headers.get('etag') },
  });
  assert.equal(fresh.status, 304, 'the new validator must revalidate the new content');
});

/** Identity representation must also use a content-hash ETag: express.static's
 * weak size+mtime tag can go stale when a same-size rewrite preserves mtime. */
test('identity ETag changes when content changes with the same size and mtime preserved', async () => {
  const assetPath = path.join(root, 'assets', 'revalidate-identity-ABCDEF12.js');
  const before = 'const version = "one";\n'.repeat(100);
  const afterContent = 'const version = "two";\n'.repeat(100);
  assert.equal(Buffer.byteLength(before), Buffer.byteLength(afterContent));
  writeFileSync(assetPath, before);
  const originalTimes = statSync(assetPath);

  const first = await request('/assets/revalidate-identity-ABCDEF12.js', { 'accept-encoding': 'identity' });
  assert.equal(first.status, 200);
  assert.equal(first.headers.get('content-encoding'), null);
  const firstEtag = first.headers.get('etag');
  assert.ok(firstEtag, 'identity response must have an ETag');
  assert.match(firstEtag, /^"[A-Za-z0-9_-]+"$/, 'identity ETag must be a strong content-hash tag');

  writeFileSync(assetPath, afterContent);
  utimesSync(assetPath, originalTimes.atime, originalTimes.mtime);

  const second = await request('/assets/revalidate-identity-ABCDEF12.js', { 'accept-encoding': 'identity' });
  assert.equal(second.status, 200);
  assert.notEqual(second.headers.get('etag'), firstEtag, 'content change must change the identity ETag');
  assert.equal(second.bytes.toString('utf8'), afterContent, 'the new content must be served');

  const stale = await fetch(`${baseUrl}/assets/revalidate-identity-ABCDEF12.js`, {
    method: 'GET',
    headers: { 'accept-encoding': 'identity', 'if-none-match': firstEtag },
  });
  assert.equal(stale.status, 200, 'the stale identity validator must not return 304 for new content');
  assert.equal(await stale.text(), afterContent, 'stale identity revalidation must return the new bytes');

  const fresh = await fetch(`${baseUrl}/assets/revalidate-identity-ABCDEF12.js`, {
    method: 'GET',
    headers: { 'accept-encoding': 'identity', 'if-none-match': second.headers.get('etag') },
  });
  assert.equal(fresh.status, 304, 'the new identity validator must revalidate the new content');
});
/** L-2: Accept-Encoding negotiation at the HTTP boundary. */

async function encodingCase(acceptEncoding) {
  return request('/assets/index-CGDkRxoO.js', { 'accept-encoding': acceptEncoding });
}

test('Accept-Encoding: gzip and mixed-case GZIP receive gzip', async () => {
  for (const header of ['gzip', 'GZIP', 'Gzip;q=0.5', 'gzip, identity;q=0']) {
    const response = await encodingCase(header);
    assert.equal(response.status, 200, header);
    assert.equal(response.headers.get('content-encoding'), 'gzip', header);
    assert.equal(response.bytes.toString('utf8'), bigJsContent, header);
  }
});

test('a wildcard accepts gzip but an explicit gzip;q=0 wins over it', async () => {
  const wildcard = await encodingCase('*');
  assert.equal(wildcard.headers.get('content-encoding'), 'gzip');

  const forbidden = await encodingCase('gzip;q=0, *;q=1');
  assert.equal(forbidden.status, 200);
  assert.equal(forbidden.headers.get('content-encoding'), null);
  assert.equal(forbidden.bytes.toString('utf8'), bigJsContent);
});

test('identity requests are served uncompressed', async () => {
  for (const header of ['identity', 'identity;q=1', 'gzip;q=0', 'deflate', '']) {
    const response = await encodingCase(header);
    assert.equal(response.status, 200, header);
    assert.equal(response.headers.get('content-encoding'), null, header);
    assert.equal(response.bytes.toString('utf8'), bigJsContent, header);
  }
});

test('a request that accepts no representation receives 406', async () => {
  for (const header of ['gzip;q=0, identity;q=0', 'identity;q=0', '*;q=0']) {
    const response = await encodingCase(header);
    assert.equal(response.status, 406, header);
    assert.equal(response.headers.get('content-encoding'), null, header);
    assert.equal(response.headers.get('vary'), 'Accept-Encoding', header);
    assert.ok(response.bytes.length > 0, 'a 406 must explain itself');
  }
});

test('an excluded encoding is never sent for a conditional request', async () => {
  const first = await request('/assets/index-CGDkRxoO.js', { 'accept-encoding': 'gzip' });
  const etag = first.headers.get('etag');
  const identityOnly = await fetch(`${baseUrl}/assets/index-CGDkRxoO.js`, {
    headers: { 'accept-encoding': 'gzip;q=0', 'if-none-match': etag },
  });
  assert.equal(identityOnly.status, 200, 'an identity client cannot revalidate the gzip variant');
  assert.equal(identityOnly.headers.get('content-encoding'), null);
});

/** L-3: dotted routes, missing assets and unmatched API paths. */

test('client routes containing dots load the SPA document', async () => {
  for (const pathname of ['/venues/4.5-star', '/venues/example.test', '/classes']) {
    const response = await request(pathname, { 'accept-encoding': 'gzip' });
    assert.equal(response.status, 200, pathname);
    assert.match(response.headers.get('content-type') ?? '', /text\/html/, pathname);
    assert.match(response.bytes.toString('utf8'), /<title>app<\/title>/, pathname);
    assert.equal(response.headers.get('cache-control'), 'no-cache', pathname);
  }
});

test('missing built assets answer 404 instead of the SPA document', async () => {
  for (const pathname of ['/assets/missing.js', '/assets/missing.css', '/assets/missing.png']) {
    const response = await request(pathname, { 'accept-encoding': 'gzip' });
    assert.equal(response.status, 404, pathname);
    assert.match(response.headers.get('content-type') ?? '', /text\/plain/, pathname);
    assert.equal(response.headers.get('cache-control'), 'no-store', pathname);
    assert.ok(!response.bytes.toString('utf8').includes('<title>app</title>'), pathname);
  }
});

test('an existing asset is served with its asset cache policy', async () => {
  const response = await request('/assets/index-CGDkRxoO.js', { 'accept-encoding': 'gzip' });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') ?? '', /javascript/);
  assert.equal(response.headers.get('cache-control'), 'public, max-age=31536000, immutable');
});

test('an unmatched API path answers 404 JSON, not the SPA', async () => {
  const response = await request('/api/marketplace/nope', { 'accept-encoding': 'gzip' });
  assert.equal(response.status, 404);
  assert.match(response.headers.get('content-type') ?? '', /application\/json/);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const body = JSON.parse(response.bytes.toString('utf8'));
  assert.equal(body.error, 'API_ROUTE_NOT_FOUND');

  const known = await request('/api/known', { 'accept-encoding': 'gzip' });
  assert.equal(known.status, 200);
});
