import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseCanonicalHttpsOrigin } from '../src/server/canonicalAppUrl.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('accepts canonical HTTPS origins only', () => {
  for (const value of [
    'https://app.example.com',
    'https://app.example.com/',
    'https://bookourspace.com',
    'https://api.bookourspace.com',
  ]) {
    assert.equal(parseCanonicalHttpsOrigin(value), new URL(value).origin, `should accept ${value}`);
  }
});

test('rejects non-canonical or unsafe APP_URL values', () => {
  const invalid = [
    undefined,
    null,
    '',
    '   ',
    'app.example.com',
    'http://app.example.com',
    'https://user:pass@app.example.com',
    'https://app.example.com/base',
    'https://app.example.com/?x=1',
    'https://app.example.com/#frag',
    'https://app.example.com:8443',
    'javascript:alert(1)',
    '//app.example.com',
    'not a url',
  ];
  for (const value of invalid) {
    assert.equal(parseCanonicalHttpsOrigin(value), null, `must reject ${JSON.stringify(value)}`);
  }
});

test('production server enforces canonical APP_URL before listening', () => {
  const server = readFileSync(path.join(ROOT, 'server.ts'), 'utf8');
  assert.match(server, /import \{ parseCanonicalHttpsOrigin \} from '\.\/src\/server\/canonicalAppUrl'/);
  assert.match(server, /if \(!parseCanonicalHttpsOrigin\(appUrl\)\) \{\s*\n\s*throw new Error\('PRODUCTION_APP_URL_INVALID'\);/);
});

test('HTTPS redirect middleware reuses the canonical validator', () => {
  const middleware = readFileSync(path.join(ROOT, 'src/server/httpsRedirect.ts'), 'utf8');
  assert.match(middleware, /parseCanonicalHttpsOrigin/);
  assert.doesNotMatch(middleware, /new URL\(String\(appUrl/);
});
