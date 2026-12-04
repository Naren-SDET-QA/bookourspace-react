import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HTACCESS = path.join(ROOT, 'public', '.htaccess');

test('static hosting ships an SPA fallback', () => {
  assert.equal(existsSync(HTACCESS), true, 'public/.htaccess must exist for Apache static hosting');
  const rules = readFileSync(HTACCESS, 'utf8');
  assert.match(rules, /RewriteEngine On/);
  assert.match(rules, /RewriteRule \^ index\.html \[L\]/);
  assert.match(rules, /RewriteCond %\{REQUEST_FILENAME\} -f/);
});

test('static hosting never fakes an /api response', () => {
  const rules = readFileSync(HTACCESS, 'utf8');
  assert.match(rules, /RewriteRule \^api\(\/\|\$\) - \[L\]/, 'API paths must not fall back to index.html');
  const apiRule = rules.indexOf('RewriteRule ^api');
  const fallback = rules.indexOf('RewriteRule ^ index.html');
  assert.ok(apiRule > 0 && apiRule < fallback, 'the API exclusion must precede the SPA fallback');
});

test('static hosting does not expose env files or source maps', () => {
  const rules = readFileSync(HTACCESS, 'utf8');
  assert.match(rules, /Require all denied/);
  assert.match(rules, /\\\.\(map\|env\)\$/);
});

test('the browser API origin is documented and defaults to same-origin', () => {
  const env = readFileSync(path.join(ROOT, '.env.example'), 'utf8');
  assert.match(env, /^VITE_WEB_API_ORIGIN=$/m, 'the variable must default to empty for same-origin hosting');
  assert.match(env, /never a Supabase host/);
});
