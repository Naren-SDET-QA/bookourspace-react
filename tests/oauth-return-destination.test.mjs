import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveOAuthReturnHash } from '../src/lib/oauthReturnDestination.ts';

test('a stored in-app module hash is restored verbatim', () => {
  assert.equal(resolveOAuthReturnHash('#services', ''), '#services');
  assert.equal(resolveOAuthReturnHash('#pg/listing-123', ''), '#pg/listing-123');
});

test('the section allowlist maps to the canonical router hash', () => {
  assert.equal(resolveOAuthReturnHash('', 'pg_hostels'), '#pg');
  assert.equal(resolveOAuthReturnHash('', 'hotel_stay'), '#stays');
  assert.equal(resolveOAuthReturnHash('', 'venues'), '#venues');
  assert.equal(resolveOAuthReturnHash('', 'not-a-section'), '');
});

test('a hash always wins over the fallback section', () => {
  assert.equal(resolveOAuthReturnHash('#classes', 'services'), '#classes');
});

test('external, scheme and protocol-relative destinations are refused', () => {
  for (const malicious of [
    'https://evil.example/steal',
    '//evil.example/steal',
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    '#javascript:alert(1)',
    '#//evil.example',
    '#a b',
    '#',
    '',
  ]) {
    assert.equal(resolveOAuthReturnHash(malicious, ''), '', malicious);
  }
});

test('non-string storage values fail closed', () => {
  assert.equal(resolveOAuthReturnHash(null, null), '');
  assert.equal(resolveOAuthReturnHash(undefined, undefined), '');
  assert.equal(resolveOAuthReturnHash({ hash: '#services' }, ['pg_hostels']), '');
});
