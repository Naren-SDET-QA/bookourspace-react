import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  BROWSER_POSITION_ATTEMPTS,
  beginBrowserPositionFromUserGesture,
  BrowserGeolocationError,
  gpsUserMessage,
  hasPendingBrowserPosition,
  readBrowserPosition,
  takePendingBrowserPosition,
} from '../src/lib/browserGeolocation.ts';

function fakeGeo(handler) {
  const calls = [];
  return {
    calls,
    getCurrentPosition(success, error, options) {
      calls.push(options);
      handler(success, error, options, calls.length);
    },
  };
}

test('Chrome GPS tries cached, then network, then high-accuracy until a fix arrives', async () => {
  const geo = fakeGeo((success, error, _options, n) => {
    if (n < 3) {
      error({ code: 2 });
      return;
    }
    success({ coords: { latitude: 17.385, longitude: 78.4867, accuracy: 18 }, timestamp: 1_700_000_000_000 });
  });
  const position = await readBrowserPosition(geo, { isSecureContext: true });
  assert.equal(position.latitude, 17.385);
  assert.equal(position.longitude, 78.4867);
  assert.equal(geo.calls.length, 3);
  assert.equal(geo.calls[0].enableHighAccuracy, false);
  assert.ok(geo.calls[0].maximumAge > 0);
  assert.equal(geo.calls[1].enableHighAccuracy, false);
  assert.equal(geo.calls[1].maximumAge, 0);
  assert.equal(geo.calls[2].enableHighAccuracy, true);
  assert.equal(BROWSER_POSITION_ATTEMPTS.length, 3);
});

test('Chrome GPS does not retry after permission is denied', async () => {
  const geo = fakeGeo((_success, error) => {
    error({ code: 1 });
  });
  await assert.rejects(
    () => readBrowserPosition(geo, { isSecureContext: true }),
    (error) => error instanceof BrowserGeolocationError && error.code === 'PERMISSION_DENIED',
  );
  assert.equal(geo.calls.length, 1);
});

test('missing Geolocation API on a secure page is UNSUPPORTED', async () => {
  await assert.rejects(
    () => readBrowserPosition(undefined, { isSecureContext: true }),
    (error) => error instanceof BrowserGeolocationError && error.code === 'UNSUPPORTED',
  );
});

test('missing Geolocation API on HTTP is INSECURE_CONTEXT', async () => {
  await assert.rejects(
    () => readBrowserPosition(null, { isSecureContext: false }),
    (error) => error instanceof BrowserGeolocationError && error.code === 'INSECURE_CONTEXT',
  );
});

test('still attempts GPS when isSecureContext is false if the API exists', async () => {
  const geo = fakeGeo((success) => {
    success({ coords: { latitude: 19.076, longitude: 72.8777, accuracy: 30 }, timestamp: Date.now() });
  });
  const position = await readBrowserPosition(geo, { isSecureContext: false });
  assert.equal(position.latitude, 19.076);
  assert.equal(geo.calls.length, 1);
});

test('HTTP with a real API that cannot get a fix maps to INSECURE_CONTEXT', async () => {
  const geo = fakeGeo((_success, error) => {
    error({ code: 2 });
  });
  await assert.rejects(
    () => readBrowserPosition(geo, { isSecureContext: false }),
    (error) => error instanceof BrowserGeolocationError && error.code === 'INSECURE_CONTEXT',
  );
  assert.equal(geo.calls.length, BROWSER_POSITION_ATTEMPTS.length);
});

test('a tap can start GPS immediately and the overlay consumes that same request', async () => {
  const geo = fakeGeo((success) => {
    success({ coords: { latitude: 17.385, longitude: 78.4867, accuracy: 12 }, timestamp: Date.now() });
  });
  const started = beginBrowserPositionFromUserGesture(geo, { isSecureContext: true });
  assert.equal(hasPendingBrowserPosition(), true);
  const pending = takePendingBrowserPosition();
  assert.equal(pending, started);
  assert.equal(hasPendingBrowserPosition(), false);
  assert.equal(takePendingBrowserPosition(), null);
  const position = await pending;
  assert.equal(position.latitude, 17.385);
  assert.equal(geo.calls.length, 1);
});

test('native GPS denial copy points to device settings, not Chrome site permissions', () => {
  const denied = gpsUserMessage('PERMISSION_DENIED', { native: true });
  assert.match(denied, /BookOurSpace/);
  assert.match(denied, /device settings/);
  assert.doesNotMatch(denied, /this site in Chrome/);
  const timeout = gpsUserMessage('TIMEOUT', { native: true });
  assert.match(timeout, /device settings/);
  assert.doesNotMatch(timeout, /in Chrome/);
  const unsupported = gpsUserMessage('UNSUPPORTED', { native: true });
  assert.match(unsupported, /device/);
});

test('GPS copy tells Chrome users how to retry instead of a dead "not available" line', () => {
  assert.match(gpsUserMessage('INSECURE_CONTEXT'), /127\.0\.0\.1/);
  assert.match(gpsUserMessage('PERMISSION_DENIED'), /Retry GPS/);
  assert.doesNotMatch(gpsUserMessage('UNSUPPORTED'), /GPS is not available in this browser/);
  const journey = readFileSync(new URL('../src/components/HelperJourney.tsx', import.meta.url), 'utf8');
  const live = readFileSync(new URL('../src/components/HelperLiveTracking.tsx', import.meta.url), 'utf8');
  const hook = readFileSync(new URL('../src/hooks/useDeviceLocation.ts', import.meta.url), 'utf8');
  const picker = readFileSync(new URL('../src/components/LocationSelector.tsx', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const bar = readFileSync(new URL('../src/components/CraftoTopServicesBar.tsx', import.meta.url), 'utf8');
  assert.match(hook, /readBrowserPosition/);
  assert.match(hook, /enableHighAccuracy: true/);
  assert.match(hook, /takePendingBrowserPosition/);
  assert.match(hook, /beginBrowserPositionFromUserGesture/);
  assert.match(hook, /startWatch\(true\)/);
  assert.match(hook, /hasFix\.current = true[\s\S]*startWatch\(true\)/);
  assert.doesNotMatch(hook, /startWatch\(true\);\s*\n\s*return \(\) =>/);
  assert.match(picker, /readBrowserPosition/);
  assert.match(picker, /takePendingBrowserPosition/);
  assert.match(app, /beginBrowserPositionFromUserGesture/);
  assert.match(bar, /Use current location/);
  assert.match(journey, /beginBrowserPositionFromUserGesture/);
  assert.match(journey, /Retry GPS/);
  assert.match(journey, /human-help-extra-address/);
  assert.doesNotMatch(journey, /GPS is not available in this browser/);
  assert.doesNotMatch(live, /GPS is not available in this browser/);
});
