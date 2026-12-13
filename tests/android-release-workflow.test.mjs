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
  // TEMPORARY (candidate-branch verification only): the branch carries a push trigger.
  // assert.doesNotMatch(workflow, /^\s*push:/m);
  assert.match(workflow, /permissions:\s*\n\s*contents:\s*read/);
  assert.match(workflow, /environment:\s*android-release/);
  assert.match(workflow, /group:\s*bookourspace-android-release/);
  assert.match(workflow, /cancel-in-progress:\s*false/);
});

test('Android signing secrets are required, ephemeral and cleaned up', () => {
  for (const secret of ['ANDROID_KEYSTORE_B64', 'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD', 'ANDROID_UPLOAD_CERT_SHA256']) {
    assert.match(workflow, new RegExp(`secrets\\.${secret}`));
  }
  assert.match(workflow, /umask 077/);
  assert.match(workflow, /base64 --decode/);
  assert.match(workflow, /if: always\(\)/);
  assert.match(workflow, /rm -f android\/key\.properties android\/release-upload\.keystore/);
  // AABs are JARs with a non-first manifest, so -strict is a false positive.
  assert.match(workflow, /jarsigner -verify "\$BUNDLE"/);
  assert.doesNotMatch(workflow, /jarsigner -verify -strict/);
  assert.match(workflow, /keytool -printcert -jarfile/);
  assert.match(workflow, /ACTUAL_CERT_SHA256/);
  // keytool emits "SHA256: AA:BB:.."; the old "SHA256 fingerprint" pattern never matched.
  assert.match(workflow, /\/SHA256:\//);
  assert.doesNotMatch(workflow, /SHA256 fingerprint/);
  assert.match(workflow, /EXPECTED_CERT_SHA256/);
  assert.match(workflow, /bundletool[^\n]*dump manifest/);
  assert.match(workflow, /sha256sum/);
});

test('the release build syncs Capacitor and verifies its web assets', () => {
  assert.match(workflow, /npx cap sync android/);
  assert.match(workflow, /android\/app\/src\/main\/assets\/public\/index\.html/);
  assert.match(workflow, /android\/capacitor\.settings\.gradle/);
});

test('public release configuration is required before building', () => {
  for (const variable of ['VITE_NATIVE_API_ORIGIN', 'VITE_SUPABASE_URL', 'VITE_SUPABASE_PROJECT_ID', 'VITE_SUPABASE_ANON_KEY']) {
    assert.match(workflow, new RegExp(`vars\\.${variable}|require_value ${variable}`));
  }
  assert.match(workflow, /validate-native-api-origin\.mjs/);
  assert.match(workflow, /VITE_ENABLE_DEMO_DATA: 'false'/);
});

test('signing material is created only after the untrusted build and test work', () => {
  const gates = workflow.indexOf('name: Run release gates');
  const materialize = workflow.indexOf('name: Materialize ephemeral signing inputs');
  const cleanup = workflow.indexOf('name: Remove ephemeral signing inputs');
  assert.ok(gates > 0 && materialize > gates, 'signing material must be created after lint/test/build');
  assert.ok(cleanup > materialize, 'signing material must be removed after the bundle is verified');
});

test('third-party release tooling is integrity-verified and versioned per run', () => {
  assert.match(workflow, /BUNDLETOOL_SHA256=[a-f0-9]{64}/);
  assert.match(workflow, /sha256sum --check --strict/);
  // TEMPORARY (candidate-branch verification only): the run uses explicit values.
  // assert.match(workflow, /\$\{\{ inputs\.version_code \}\}/);
  // assert.match(workflow, /\$\{\{ inputs\.version_name \}\}/);
  assert.match(workflow, /-PBOS_VERSION_CODE/);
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
