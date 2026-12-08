import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addLocalIsoDays,
  applyStayCheckIn,
  applyStayCheckOut,
  clampDateTimeToMin,
  clampDateToMin,
  isPastLocalDate,
  localDateTimeMin,
  localIsoDate,
  nightsBetweenLocalIso,
  stayDateRangeMessage,
} from '../src/lib/bookingDateLimits.ts';

test('localIsoDate uses the local calendar day', () => {
  const now = new Date(2026, 11, 8, 23, 30, 0);
  assert.equal(localIsoDate(now), '2026-12-08');
});

test('clampDateToMin rejects previous dates', () => {
  assert.equal(clampDateToMin('2026-12-01', '2026-12-08'), '2026-12-08');
  assert.equal(clampDateToMin('2026-12-09', '2026-12-08'), '2026-12-09');
  assert.equal(clampDateToMin('', '2026-12-08'), '');
});

test('isPastLocalDate is true only before today', () => {
  const now = new Date(2026, 11, 8, 10, 0, 0);
  assert.equal(isPastLocalDate('2026-12-07', now), true);
  assert.equal(isPastLocalDate('2026-12-08', now), false);
  assert.equal(isPastLocalDate('2026-12-09', now), false);
});

test('addLocalIsoDays stays on the local calendar', () => {
  assert.equal(addLocalIsoDays('2026-12-08', 1), '2026-12-09');
  assert.equal(addLocalIsoDays('2026-12-31', 1), '2027-01-01');
});

test('localDateTimeMin uses local wall clock', () => {
  const now = new Date(2026, 11, 8, 9, 5, 0);
  assert.equal(localDateTimeMin(now), '2026-12-08T09:05');
});

test('clampDateTimeToMin rejects earlier values', () => {
  assert.equal(clampDateTimeToMin('2026-12-07T23:00', '2026-12-08T09:05'), '2026-12-08T09:05');
  assert.equal(clampDateTimeToMin('2026-12-08T10:00', '2026-12-08T09:05'), '2026-12-08T10:00');
});

test('nightsBetweenLocalIso is calendar nights', () => {
  assert.equal(nightsBetweenLocalIso('2026-12-08', '2026-12-10'), 2);
  assert.equal(nightsBetweenLocalIso('2026-12-08', '2026-12-08'), 0);
});

test('stayDateRangeMessage rejects reversed and past ranges', () => {
  assert.match(stayDateRangeMessage('', '', '2026-12-08'), /check-in and check-out/);
  assert.match(stayDateRangeMessage('2026-12-08', '2026-12-08', '2026-12-08'), /after check-in/);
  assert.match(stayDateRangeMessage('2026-12-07', '2026-12-09', '2026-12-08'), /before today/);
  assert.equal(stayDateRangeMessage('2026-12-08', '2026-12-10', '2026-12-08'), '');
});

test('applyStayCheckIn and applyStayCheckOut keep checkout after check-in', () => {
  assert.deepEqual(applyStayCheckIn('2026-12-08', '2026-12-08', '2026-12-08'), {
    checkIn: '2026-12-08',
    checkOut: '2026-12-09',
  });
  assert.deepEqual(applyStayCheckOut('2026-12-08', '2026-12-07', '2026-12-08'), {
    checkIn: '2026-12-08',
    checkOut: '2026-12-09',
  });
  assert.deepEqual(applyStayCheckIn('2026-12-01', '2026-12-20', '2026-12-08'), {
    checkIn: '2026-12-08',
    checkOut: '2026-12-20',
  });
});
