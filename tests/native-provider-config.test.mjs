import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(new URL('..', import.meta.url).pathname);
const validator = fs.readFileSync(path.join(root, 'scripts/validate-native-provider-config.mjs'), 'utf8');
const setup = fs.readFileSync(path.join(root, 'docs/release/BOOKOURSPACE_NATIVE_PUSH_OWNER_SETUP.md'), 'utf8');

test('native provider validation fails closed and does not expose credentials', () => {
  assert.match(validator, /google-services\.json/);
  assert.match(validator, /com\.bookourspace\.app/);
  assert.match(validator, /APPLE_TEAM_ID/);
  assert.match(validator, /process\.exitCode = 2/);
  assert.doesNotMatch(validator, /console\.log\(.*private|console\.log\(.*secret/i);
});

test('owner setup identifies server-side provider and hosted-link dependencies', () => {
  assert.match(setup, /APNs authentication key ID/);
  assert.match(setup, /register-device-token/);
  assert.match(setup, /HTTP 200/);
  assert.match(setup, /Never put the `\.p8` key/);
});
