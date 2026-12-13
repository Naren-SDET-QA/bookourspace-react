import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { publicErrorMessage } from '../src/server/safeLogging.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('a database driver message is never echoed to the client', () => {
  const driverError = Object.assign(
    new Error('duplicate key value violates unique constraint "stay_properties_listing_id_key"'),
    { code: '23505' },
  );
  const message = publicErrorMessage(driverError, 'That stay could not be saved.');
  assert.equal(message, 'That stay could not be saved.');
  assert.doesNotMatch(message, /duplicate key|constraint|relation|column|pg_/i);
});

test('a provider message is never echoed to the client', () => {
  assert.equal(
    publicErrorMessage(new Error('connect ECONNREFUSED 10.0.0.5:5432'), 'Availability lookup failed.'),
    'Availability lookup failed.',
  );
});

test('stay and platform 5xx handlers do not interpolate raw error messages', () => {
  for (const [file, source] of [
    ['src/server/stayApi.ts', read('src/server/stayApi.ts')],
    ['src/server/platformApi.ts', read('src/server/platformApi.ts')],
  ]) {
    // A response payload must not carry `error?.message`/`err?.message`.
    assert.doesNotMatch(
      source,
      /(?:error|err)\?\.message\s*\|\|/,
      `${file} must use publicErrorMessage() in a response payload`,
    );
  }
  assert.match(read('src/server/stayApi.ts'), /publicErrorMessage\(/);
  assert.match(read('src/server/platformApi.ts'), /publicErrorMessage\(/);
});
