import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/mobile/nativeApp.ts', import.meta.url), 'utf8');

test('native URL/back listeners are registered even when the Supabase client is unavailable', () => {
  assert.doesNotMatch(source, /!Capacitor\.isNativePlatform\(\)\s*\|\|\s*!supabaseClient/);
  assert.match(source, /if \(!Capacitor\.isNativePlatform\(\)\) return Promise\.resolve\(\)/);
  assert.match(source, /callback\.kind === 'error' \|\| !supabaseClient/);
  assert.match(source, /App\.addListener\('appUrlOpen'/);
  assert.match(source, /App\.addListener\('backButton'/);
});
