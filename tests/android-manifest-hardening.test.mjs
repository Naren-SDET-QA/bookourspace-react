import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const manifest = read('android/app/src/main/AndroidManifest.xml');
const filePaths = read('android/app/src/main/res/xml/file_paths.xml');
const gradle = read('android/app/build.gradle');
const capacitor = read('capacitor.config.ts');

test('the FileProvider exposes only the app cache, never all external storage', () => {
  // A stolen/leaked content URI grant must not reach the whole external tree.
  assert.doesNotMatch(filePaths, /external-path/);
  assert.doesNotMatch(filePaths, /external-files-path/);
  assert.match(filePaths, /cache-path/);
});

test('the FileProvider cannot be exported and grants are per-URI', () => {
  assert.match(manifest, /android:name="androidx\.core\.content\.FileProvider"/);
  assert.match(manifest, /android:exported="false"/);
  assert.match(manifest, /android:grantUriPermissions="true"/);
  assert.match(manifest, /@xml\/file_paths/);
});

test('the Android application is not debuggable, not backupable and not cleartext', () => {
  assert.match(manifest, /android:allowBackup="false"/);
  assert.doesNotMatch(manifest, /android:debuggable="true"/);
  assert.doesNotMatch(manifest, /android:usesCleartextTraffic="true"/);
});

test('release bundles refuse the local default versionCode', () => {
  // The workflow passes -PBOS_VERSION_CODE/-PBOS_VERSION_NAME; a manual bundle
  // without them must fail instead of shipping versionCode=1.
  assert.match(gradle, /gradle\.taskGraph\.whenReady/);
  assert.match(gradle, /BOS_VERSION_CODE/);
  assert.match(gradle, /BOS_VERSION_NAME/);
  assert.match(gradle, /GradleException/);
});

test('the native app loads bundled assets and never a remote web origin', () => {
  assert.match(capacitor, /appId:\s*'com\.bookourspace\.app'/);
  assert.match(capacitor, /webDir:\s*'dist'/);
  assert.doesNotMatch(capacitor, /server:\s*\{[^}]*url:/s);
  assert.match(capacitor, /androidScheme:\s*'https'/);
});

test('every dangerous Android permission has a first-party feature code path', () => {
  const dangerous = [
    ['CAMERA', 'android/app/src/main/AndroidManifest.xml', 'src/components/stay/BookingQrCameraScanner.tsx'],
    ['RECORD_AUDIO', 'android/app/src/main/AndroidManifest.xml', 'src/components/VoiceRegistrationModal.tsx'],
  ];
  for (const [permission, manifestPath, sourcePath] of dangerous) {
    assert.match(read(manifestPath), new RegExp(`android\\.permission\\.${permission}`));
    assert.ok(read(sourcePath).length > 0, `${permission} must be backed by first-party code`);
  }
  assert.match(manifest, /android\.permission\.ACCESS_FINE_LOCATION/);
  assert.match(manifest, /android\.permission\.ACCESS_COARSE_LOCATION/);
});
