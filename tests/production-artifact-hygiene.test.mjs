import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

/**
 * Production artifact hygiene contracts.
 *
 * These are static checks: they run without a build, and additionally inspect
 * dist/ when a local build exists. They lock in the Phase 66 fixes that are
 * easy to regress: static-host headers, local env isolation, no hardcoded
 * payment test key, and no dev-only login surface in the production bundle.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(path.join(ROOT, relative), 'utf8');

function distFiles() {
  const dist = path.join(ROOT, 'dist');
  if (!existsSync(dist)) return [];
  const files = [];
  const visit = (dir) => {
    for (const entry of readdirSync(dir)) {
      const full = path.join(dir, entry);
      if (statSync(full).isDirectory()) visit(full);
      else if (/\.(?:js|mjs|html|css)$/.test(entry)) files.push(full);
    }
  };
  visit(dist);
  return files;
}

test('the static host sets the same browser baseline as the Express server', () => {
  const htaccess = read('public/.htaccess');
  for (const header of [
    'X-Content-Type-Options',
    'X-Frame-Options',
    'Referrer-Policy',
    'Permissions-Policy',
    'Content-Security-Policy',
    'Strict-Transport-Security',
  ]) {
    assert.match(htaccess, new RegExp(header), `${header} must be served by the static host`);
  }
  assert.match(htaccess, /frame-ancestors 'self'/);
  assert.match(htaccess, /object-src 'none'/);
});

test('a production build never loads the developer env files', () => {
  const build = read('scripts/production-vite-build.mjs');
  assert.match(build, /BOS_DISABLE_ENV_FILE_LOADING: '1'/);
  assert.match(build, /VITE_BOS_LOCAL_DEV_AUTH: '0'/);
  assert.match(build, /VITE_ENABLE_DEMO_DATA: 'false'/);
});

test('no hardcoded payment test key or unconditional dev login page remains', () => {
  const button = read('src/components/RazorpayPayNowButton.tsx');
  assert.doesNotMatch(button, /rzp_test_[A-Za-z0-9]+/);
  assert.match(button, /Payment gateway is not configured for this build/);

  const app = read('src/App.tsx');
  assert.match(app, /const SimpleLoginPage = import\.meta\.env\?\.DEV/);
  assert.doesNotMatch(app, /const SimpleLoginPage = lazy\(/);
});

test('the built browser artifacts contain no dev endpoint or test key', () => {
  const files = distFiles();
  if (files.length === 0) return; // `npm test` may run before `npm run build`.
  const offenders = [];
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    if (/rzp_test_TIVzop8X6CjVX9/.test(source)) offenders.push(`${file}: razorpay test key`);
    if (/\/api\/auth\/local-dev\/session/.test(source)) offenders.push(`${file}: dev sign-in endpoint`);
  }
  assert.deepEqual(offenders, []);
});
