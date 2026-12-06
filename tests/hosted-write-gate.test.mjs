import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  checkHostedWriteGate,
  projectRefFromApiUrl,
  projectRefFromDatabaseUrl,
} from '../scripts/lib/hosted-write-gate.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://abcdefghij0123456789.supabase.co';
// Assembled at runtime so the repository never stores a complete
// credential-shaped URL literal.
const FAKE_PASSWORD = 'fake';
const DIRECT_DB = 'postgresql://postgres:' + FAKE_PASSWORD + '@db.abcdefghij0123456789.supabase.co:5432/postgres';
const POOLER_DB = 'postgresql://postgres.abcdefghij0123456789:' + FAKE_PASSWORD + '@aws-0-ap-south-1.pooler.supabase.com:5432/postgres';

test('resolves the project ref from API, direct and pooler URLs', () => {
  assert.equal(projectRefFromApiUrl(API), 'abcdefghij0123456789');
  assert.equal(projectRefFromDatabaseUrl(DIRECT_DB), 'abcdefghij0123456789');
  assert.equal(projectRefFromDatabaseUrl(POOLER_DB), 'abcdefghij0123456789');
  assert.equal(projectRefFromApiUrl('https://example.com'), '');
  assert.equal(projectRefFromDatabaseUrl('postgresql://postgres@127.0.0.1:5432/dev'), '');
  assert.equal(projectRefFromApiUrl('not a url'), '');
});

test('a pooler URL resolves the tenant it names, and the gate refuses the mismatch', () => {
  const otherTenant = POOLER_DB.replace('postgres.abcdefghij0123456789', 'postgres.zyxwvutsrq9876543210');
  assert.equal(projectRefFromDatabaseUrl(otherTenant), 'zyxwvutsrq9876543210');
  const result = checkHostedWriteGate({ supabaseUrl: API, databaseUrl: otherTenant, approved: 'zyxwvutsrq9876543210' });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'unpinned-target');
  assert.match(result.message, /api: abcdefghij0123456789, database: zyxwvutsrq9876543210/);
});

test('refuses an unpinned or mismatched target before any approval check', () => {
  const mismatched = checkHostedWriteGate({
    supabaseUrl: API,
    databaseUrl: 'postgresql://postgres:' + FAKE_PASSWORD + '@db.zyxwvutsrq9876543210.supabase.co:5432/postgres',
    approved: 'abcdefghij0123456789',
  });
  assert.equal(mismatched.ok, false);
  assert.match(mismatched.message, /No connection was attempted/);

  const loopback = checkHostedWriteGate({
    supabaseUrl: API,
    databaseUrl: 'postgresql://postgres@127.0.0.1:55440/bookourspace_dev',
    approved: 'abcdefghij0123456789',
  });
  assert.equal(loopback.ok, false);
  assert.equal(loopback.reason, 'unpinned-target');
});

test('refuses when the owner approval is missing, empty or for another project', () => {
  for (const approved of [undefined, '', '   ', 'zyxwvutsrq9876543210']) {
    const result = checkHostedWriteGate({ supabaseUrl: API, databaseUrl: DIRECT_DB, approved });
    assert.equal(result.ok, false, `approved=${String(approved)}`);
    assert.equal(result.reason, 'missing-approval');
    assert.match(result.message, /BOS_HOSTED_WRITE_APPROVED=abcdefghij0123456789/);
    assert.match(result.message, /No connection was attempted/);
  }
});

test('authorizes only the exact project reference the owner approved', () => {
  const ok = checkHostedWriteGate({ supabaseUrl: API, databaseUrl: POOLER_DB, approved: 'abcdefghij0123456789' });
  assert.equal(ok.ok, true);
  assert.equal(ok.ref, 'abcdefghij0123456789');
  const padded = checkHostedWriteGate({ supabaseUrl: API, databaseUrl: DIRECT_DB, approved: ' abcdefghij0123456789 ' });
  assert.equal(padded.ok, true);
});

test('the media verifier still refuses before configuring a connection', () => {
  const script = path.join(ROOT, 'scripts/verify-media-pipeline.mjs');
  const result = spawnSync(process.execPath, [script], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { PATH: process.env.PATH },
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Missing Supabase configuration/);
  assert.doesNotMatch(result.stdout, /PASS/);
});
