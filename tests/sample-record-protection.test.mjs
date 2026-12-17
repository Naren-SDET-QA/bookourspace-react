import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SQL = readFileSync(
  path.join(ROOT, 'supabase/recovery/sample_record_protection.sql'),
  'utf8',
);
const REPORT = readFileSync(
  path.join(ROOT, 'docs/release/BOOKOURSPACE_CONTROLLED_LAUNCH_BLOCKER_REMEDIATION_REPORT.md'),
  'utf8',
);

const MEDIA_ID = '1739b44f-3a47-4d0f-a1fd-0e42a2088747';
const PARENT = 'bos-media-test-20261105';
const OWNER = '887f5e06-e06d-4bee-a5a2-081f6cbd32ec';
const AUTH_IDS = [
  '887f5e06-e06d-4bee-a5a2-081f6cbd32ec',
  '1b1a1ed6-c53b-4de2-a7b8-f95bbb09f6a4',
  '054f934b-9735-4a60-a598-3ad1c84a4829',
  '0b9efa02-150d-409d-b38e-7dbeb2df5565',
  '0bb430f4-d86a-43cc-8d9f-8398cbc30b21',
  '45fb3b1c-b701-4fd3-a168-eb0d85ae036d',
  'a979701c-8821-4ce2-8ae1-a1139ee4a158',
  'c9693d02-09e3-4fca-99cb-c445488155e1',
];

test('sample protection is inert, never deletes, and names the classified set', () => {
  assert.match(SQL, /current_setting\('bos\.sample_protection_apply_approved', true\)/);
  assert.match(SQL, /begin read only;/);
  assert.match(SQL, /rollback;/);
  assert.doesNotMatch(SQL, /^\s*delete\s+from/im);
  assert.doesNotMatch(SQL, /drop table/i);
  assert.match(SQL, /SAMPLE_RECORD_PROTECTED/);
  assert.match(SQL, new RegExp(MEDIA_ID));
  assert.match(SQL, new RegExp(PARENT));
  assert.match(SQL, new RegExp(OWNER));
  for (const id of AUTH_IDS) assert.match(SQL, new RegExp(id));
});

test('BEFORE DELETE triggers cover media, storage objects, and the eight Auth users', () => {
  assert.match(SQL, /before delete on public\.media_assets/);
  assert.match(SQL, /before delete on storage\.objects/);
  assert.match(SQL, /before delete on auth\.users/);
  assert.match(SQL, /original-ec263ce3fce94b09\.jpg/);
  assert.match(SQL, /w320-ec263ce3fce94b09\.webp/);
});

test('the remediation report records the same classified identifiers', () => {
  assert.match(REPORT, new RegExp(MEDIA_ID));
  assert.match(REPORT, new RegExp(PARENT));
  assert.match(REPORT, /8 Auth users/);
  assert.match(REPORT, /Do not bulk-delete/);
});
