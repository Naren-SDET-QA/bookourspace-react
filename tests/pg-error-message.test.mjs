import assert from 'node:assert/strict';
import test from 'node:test';
import { PgBookingClientError, pgErrorMessage } from '../src/lib/pgBookingClient.ts';

test('pgErrorMessage maps inventory failures to a customer-facing note', () => {
  assert.match(
    pgErrorMessage(new PgBookingClientError('PG_BOOKINGS_POSTGRES_UNAVAILABLE', 503)),
    /Rooms are temporarily unavailable/,
  );
  assert.match(
    pgErrorMessage(new Error('PG_INVENTORY_NOT_CONFIGURED')),
    /has not published bed inventory/,
  );
  assert.match(pgErrorMessage(new Error('PG_INVENTORY_UNAVAILABLE')), /call the owner/i);
});
