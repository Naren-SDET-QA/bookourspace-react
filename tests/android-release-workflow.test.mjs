import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const workflow = read('.github/workflows/android-release.yml');
const gradle = read('android/app/build.gradle');
const gitignore = read('.gitignore');

test('Android release is manual, read-only and bound to the protected environment', () => {
  assert.match(workflow, /workflow_dispatch:/);
  assert.doesNotMatch(workflow, /^\s*pull_request:/m);
  assert.doesNotMatch(workflow, /^\s*push:/m);
  assert.match(workflow, /permissions:\s*\n\s*contents:\s*read/);
  assert.match(workflow, /environment:\s*android-release/);
  assert.match(workflow, /group:\s*bookourspace-android-release/);
  assert.match(workflow, /cancel-in-progress:\s*false/);
});

test('all protected signing secrets are required, ephemeral and cleaned up', () => {
  for (const secret of ['ANDROID_KEYSTORE_B64', 'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD', 'ANDROID_UPLOAD_CERT_SHA256']) {
    assert.match(workflow, new RegExp(`secrets\\.${secret}`));
  }
  assert.match(workflow, /umask 077/);
  assert.match(workflow, /base64 --decode/);
  assert.match(workflow, /if: always\(\)/);
  assert.match(workflow, /rm -f android\/key\.properties android\/release-upload\.keystore/);
  assert.match(workflow, /jarsigner -verify -strict/);
  assert.match(workflow, /bundletool[^\n]*dump manifest/);
  assert.match(workflow, /sha256sum/);
});

test('certificate fingerprint verification fails closed and compares normalized SHA-256 values', () => {
  const normalizeFingerprint = (value) => value.replace(/[\s:]/g, '').toLowerCase();
  const isFingerprint = (value) => /^[0-9a-f]{64}$/.test(value);
  const approved = normalizeFingerprint('AA:bb ' + '1'.repeat(60));
  const matching = normalizeFingerprint('aabb' + '1'.repeat(60));
  const mismatching = normalizeFingerprint('aacc' + '1'.repeat(60));
  assert.equal(isFingerprint(approved), true);
  assert.equal(isFingerprint(matching), true);
  assert.equal(matching, approved);
  assert.notEqual(mismatching, approved);
  assert.equal(isFingerprint(normalizeFingerprint('not-a-fingerprint')), false);
  assert.match(workflow, /ANDROID_UPLOAD_CERT_SHA256/);
  assert.match(workflow, /keytool -exportcert -rfc/);
  assert.match(workflow, /openssl x509 -noout -fingerprint -sha256/);
  assert.match(workflow, /does not match the approved value/);
});

test('Publishing is disabled until a separate approved release process exists', () => {
  assert.match(workflow, /publish:/);
  assert.match(workflow, /options: \['false'\]/);
  assert.doesNotMatch(workflow, /r0adkll|upload-google-play|google-play-gradle/i);
});

test('Signing files are never committed and release stays unsigned without secrets', () => {
  assert.match(gitignore, /^\*\.keystore$/m);
  assert.match(gitignore, /^key\.properties$/m);
  assert.match(gradle, /if \(keystorePropertiesFile\.exists\(\)\)/);
  assert.match(gradle, /Release signing is optional/);
  assert.doesNotMatch(gradle, /storePassword\s*=\s*['"][^'"]+['"]/);
});
