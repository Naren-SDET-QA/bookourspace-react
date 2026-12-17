import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const source = fs.readFileSync(`${root}/src/mobile/nativePushNotifications.ts`, 'utf8');
const manifest = fs.readFileSync(`${root}/android/app/src/main/AndroidManifest.xml`, 'utf8');
const entitlements = fs.readFileSync(`${root}/ios/App/App/App.entitlements`, 'utf8');
const links = JSON.parse(fs.readFileSync(`${root}/public/.well-known/assetlinks.json`, 'utf8'));

test('native push lifecycle requests permission and handles registration, foreground and taps', () => {
  assert.match(source, /checkPermissions/);
  assert.match(source, /requestPermissions/);
  assert.match(source, /PushNotifications\.register/);
  assert.match(source, /pushNotificationReceived/);
  assert.match(source, /pushNotificationActionPerformed/);
  assert.doesNotMatch(source, /localStorage|sessionStorage/);
});

test('native link declarations are present but provider entitlements remain explicit', () => {
  assert.match(manifest, /android:autoVerify="true"/);
  assert.match(manifest, /android:host="bookourspace\.com"/);
  assert.match(manifest, /POST_NOTIFICATIONS/);
  assert.match(entitlements, /applinks:bookourspace\.com/);
  assert.equal(links[0].target.package_name, 'com.bookourspace.app');
});
