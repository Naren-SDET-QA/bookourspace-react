import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  HUMAN_HELP_BOOKINGS_KEY,
  formatJourneyDistance,
  formatJourneyEta,
  loadHumanHelpBookings,
  saveHumanHelpBooking,
} from '../src/lib/humanHelpBookings.ts';
import {
  DEFAULT_URBAN_SPEED_MPS,
  deriveJourneyMetrics,
  etaSecondsFromDistance,
  haversineMeters,
} from '../src/lib/deliveryTracking.ts';

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

function mockStorage() {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
  };
}

test('Human Help bookings persist locally with booking details', () => {
  mockStorage();
  const booking = {
    id: 'BOS-2026-1234',
    bookingRef: 'BOS-2026-1234',
    taskType: 'shopping-assistant',
    taskLabel: 'Shopping Assistant',
    description: 'Buy vegetables',
    address: 'Banjara Hills, Hyderabad',
    extraAddress: '',
    durationLabel: '2 hours',
    hours: 2,
    helpers: 1,
    amount: 247.8,
    currency: 'INR',
    status: 'confirmed',
    createdAt: '2026-12-08T10:00:00.000Z',
    scheduledDate: '2026-12-08',
    timeSlot: '10:00',
    customerLat: 17.385,
    customerLng: 78.4867,
    trackingEnabled: true,
  };
  saveHumanHelpBooking(booking);
  const loaded = loadHumanHelpBookings();
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].bookingRef, 'BOS-2026-1234');
  assert.equal(loaded[0].address, 'Banjara Hills, Hyderabad');
  assert.equal(loaded[0].taskLabel, 'Shopping Assistant');
  assert.equal(loaded[0].amount, 247.8);
  assert.equal(JSON.parse(localStorage.getItem(HUMAN_HELP_BOOKINGS_KEY))[0].id, booking.id);
});

test('journey distance and ETA come from coordinates, not a hardcoded 2.4 km', () => {
  const meters = haversineMeters(0, 0, 0, 0.01);
  assert.ok(Number.isFinite(meters));
  assert.ok(Math.abs(meters - 1111.95) < 2);
  assert.equal(etaSecondsFromDistance(meters, DEFAULT_URBAN_SPEED_MPS), meters / DEFAULT_URBAN_SPEED_MPS);
  const metrics = deriveJourneyMetrics(
    { latitude: 17.385, longitude: 78.4867 },
    { latitude: 17.385, longitude: 78.4967 },
  );
  assert.ok(metrics);
  assert.notEqual(formatJourneyDistance(metrics.distanceMeters), '2.4 km');
  assert.notEqual(formatJourneyEta(metrics.etaSeconds), '47 min');
  assert.equal(formatJourneyDistance(240), '240 m');
  assert.equal(formatJourneyEta(90), '2 min');
  assert.equal(deriveJourneyMetrics({ latitude: 17.385, longitude: 78.4867 }, null), null);
});

test('Style 2 Human Help uses live GPS while booking and shows details in My Orders', () => {
  const journey = source('src/components/HelperJourney.tsx');
  const triangle = source('src/components/HomeTriangleExperience.tsx');
  const live = source('src/components/HelperLiveTracking.tsx');
  assert.match(journey, /saveHumanHelpBooking/);
  assert.match(journey, /useDeviceLocation/);
  assert.match(journey, /DeliveryTrackingMap/);
  assert.match(journey, /data-testid="human-help-booking-gps"/);
  assert.match(journey, /Retry GPS/);
  assert.match(journey, /human-help-extra-address/);
  assert.match(journey, /setLocations\('multiple'\)/);
  assert.doesNotMatch(journey, /GPS is not available in this browser/);
  assert.match(journey, /Track live GPS/);
  assert.doesNotMatch(journey, /2\.4 km/);
  assert.doesNotMatch(journey, /47 min/);
  assert.match(triangle, /loadHumanHelpBookings/);
  assert.match(triangle, /data-testid="human-help-orders"/);
  assert.match(triangle, /data-testid="human-help-order-card"/);
  assert.match(triangle, /data-testid="human-help-my-bookings"/);
  assert.match(triangle, /Track live GPS/);
  assert.doesNotMatch(triangle, /this sample preview does not create real orders/);
  assert.doesNotMatch(triangle, /aria-label="Bottom navigation"/);
  assert.doesNotMatch(triangle, /label: 'My Orders'/);
  assert.doesNotMatch(triangle, /!inline && \(\s*<nav/);
  assert.match(live, /DeliveryTrackingMap/);
  assert.match(live, /useDeviceLocation/);
  assert.match(live, /Waiting for assigned helper GPS/);
  assert.match(live, /human-help-live-retry-gps/);
  assert.match(live, /useDeliveryTracking/);
  assert.doesNotMatch(live, /INITIAL_ETA_SECONDS/);
  assert.doesNotMatch(live, /STAGE_SECONDS/);
  assert.doesNotMatch(live, /Ravi Kumar/);
  assert.doesNotMatch(live, /fallbackPoint/);
  assert.doesNotMatch(live, /All GPS/i);
  assert.doesNotMatch(live, /BroadcastChannel/);
});
