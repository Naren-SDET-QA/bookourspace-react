import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const proxy = fs.readFileSync('functions/api/[[path]].ts', 'utf8');
const redirects = fs.readFileSync('public/_redirects', 'utf8');
const headers = fs.readFileSync('public/_headers', 'utf8');
const wrangler = fs.readFileSync('wrangler.toml', 'utf8');

test('Cloudflare Pages API boundary is fail-closed and not an open proxy', () => {
  assert.match(proxy, /BOOKOURSPACE_API_ORIGIN/);
  assert.match(proxy, /url\.protocol !== 'https:'/);
  assert.match(proxy, /API_ORIGIN_NOT_CONFIGURED/);
  assert.match(proxy, /API_UPSTREAM_UNAVAILABLE/);
  assert.doesNotMatch(proxy, /SUPABASE_SERVICE_ROLE|SUPABASE_SECRET_KEY|BOS_SERVER_HMAC_SECRET/);
  assert.match(proxy, /responseHeaders\.delete\('set-cookie'\)/);
});

test('Pages preserves SPA navigation and disables API/assets caching', () => {
  assert.match(redirects, /\/api\/\* \/api\/:splat 200/);
  assert.match(redirects, /\/\* \/index\.html 200/);
  assert.match(headers, /\/api\/\*/);
  assert.match(headers, /Cache-Control: no-store/);
  assert.match(headers, /\/assets\/\*/);
  assert.match(wrangler, /pages_build_output_dir = "dist"/);
});
