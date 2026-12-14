import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(path.join(ROOT, relative), 'utf8');

const capacitor = read('capacitor.config.ts');
const android = read('android/app/build.gradle');
const ios = read('ios/App/App.xcodeproj/project.pbxproj');
const gitignore = read('.gitignore');

const APP_ID = /appId:\s*'([^']+)'/.exec(capacitor)?.[1];

test('the native app id is identical across Capacitor, Android and iOS', () => {
  assert.ok(APP_ID, 'capacitor.config.ts must declare appId');
  assert.match(android, new RegExp(`namespace = "${APP_ID}"`));
  assert.match(android, new RegExp(`applicationId "${APP_ID}"`));

  const allIosIds = [...ios.matchAll(/PRODUCT_BUNDLE_IDENTIFIER = ([^;]+);/g)].map((m) => m[1].trim());
  // The XCUITest runner is a separate test bundle and must not reuse the app id.
  const iosIds = allIosIds.filter((id) => !id.endsWith('.uitests'));
  assert.ok(iosIds.length > 0, 'iOS project must declare PRODUCT_BUNDLE_IDENTIFIER for the app target');
  for (const id of iosIds) assert.equal(id, APP_ID, `iOS app bundle id ${id} must match Capacitor appId`);
  assert.ok(allIosIds.includes(`${APP_ID}.uitests`), 'UI test bundle id should be namespaced under the app id');
});

test('the web build directory is the one Capacitor syncs', () => {
  assert.match(capacitor, /webDir:\s*'dist'/);
});

test('Android release builds use signing only when a keystore config is present', () => {
  assert.match(android, /def keystorePropertiesFile = rootProject\.file\('key\.properties'\)/);
  assert.match(android, /if \(keystorePropertiesFile\.exists\(\)\)/);
  assert.match(android, /signingConfigs \{/);
  assert.match(android, /signingConfig signingConfigs\.release/, 'release build type must reference the signing config');
  // `file(...)` inside the app module resolves to android/app, but the release
  // workflow materializes the keystore at android/. Resolve via rootProject.
  assert.match(android, /storeFile rootProject\.file\(keystoreProperties\['storeFile'\]\)/);
});

test('keystore configuration is never committed', () => {
  assert.match(gitignore, /key\.properties/);
  assert.match(gitignore, /\.keystore|\.jks/, 'keystore files must be ignored');
});

test('both platforms carry explicit build numbers and versions', () => {
  // versionCode/versionName are Gradle properties so the release workflow can
  // supply an approved, strictly increasing value instead of a hardcoded one.
  assert.match(android, /findProperty\('BOS_VERSION_CODE'\)/);
  assert.match(android, /findProperty\('BOS_VERSION_NAME'\)/);
  assert.doesNotMatch(android, /^\s*versionCode \d+$/m, 'versionCode must not be hardcoded');

  const marketing = [...ios.matchAll(/MARKETING_VERSION = ([^;]+);/g)].map((m) => m[1].trim());
  const buildNumbers = [...ios.matchAll(/CURRENT_PROJECT_VERSION = ([^;]+);/g)].map((m) => m[1].trim());
  assert.ok(marketing.length >= 2 && buildNumbers.length >= 2, 'iOS must define version and build for Debug and Release');
  assert.equal(new Set(marketing).size, 1, 'iOS version must be identical across configurations');
  assert.equal(new Set(buildNumbers).size, 1, 'iOS build number must be identical across configurations');
  assert.match(marketing[0], /^\d+(\.\d+)*$/);
});
