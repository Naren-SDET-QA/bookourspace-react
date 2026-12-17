import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const worker = fs.readFileSync(`${root}/public/sw.js`, 'utf8');
const registration = fs.readFileSync(`${root}/src/utils/marketplaceCache.ts`, 'utf8');

test('PWA worker caches only same-origin static assets and never API/private traffic', () => {
  assert.match(worker, /url\.origin !== self\.location\.origin/);
  assert.match(worker, /url\.pathname\.startsWith\('\/api\/'\)/);
  assert.match(worker, /request\.mode === 'navigate'/);
  assert.match(worker, /STATIC_CACHE = 'bos-static-v1'/);
  assert.doesNotMatch(worker, /registration\.unregister/);
});

test('browser registers the PWA worker only in secure or local contexts', () => {
  assert.match(registration, /navigator\.serviceWorker\.register\('\/sw\.js'/);
  assert.match(registration, /window\.location\.protocol !== 'https:'/);
  assert.match(registration, /window\.location\.hostname !== 'localhost'/);
});
