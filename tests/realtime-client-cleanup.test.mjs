import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('global RLS Realtime channel subscribes only to published, consumed tables and coalesces refreshes', () => {
  const source = read('src/lib/supabaseClient.ts');
  const channelBlock = source.slice(source.indexOf('export function subscribeToRlsChanges'), source.indexOf('GOOGLE-ONLY OAUTH'));
  for (const dead of ['enquiries', 'reviews', 'user_module_configs', 'seat_locks']) {
    assert.doesNotMatch(channelBlock, new RegExp(`table: '${dead}'`), `${dead} must not be subscribed by the global channel`);
  }
  for (const required of ['listings', 'bookings', 'notifications', 'profiles', 'platform_config_versions']) {
    assert.match(channelBlock, new RegExp(`table: '${required}'`), `${required} subscription should remain`);
  }
  assert.match(channelBlock, /refreshTimer/);
  assert.match(channelBlock, /750/);
  assert.match(channelBlock, /clearTimeout\(refreshTimer\)/);
});

test('delivery tracking does not subscribe to the unpublished service_bookings table', () => {
  const source = read('src/lib/deliveryTrackingClient.ts');
  assert.doesNotMatch(source, /table: 'service_bookings'/);
  for (const table of ['service_tracking_locations', 'service_tracking_events', 'service_delivery_profiles']) {
    assert.match(source, new RegExp(`table: '${table}'`));
  }
});

test('module flags and live edit use unique channel topics per subscription', () => {
  const flags = read('src/lib/stayDiscoveryData.ts');
  const edit = read('src/lib/liveEdit/realtime.ts');
  assert.match(flags, /moduleFlagsChannelSequence \+= 1/);
  assert.match(flags, /channel\(`platform-module-flags-changes-\$\{moduleFlagsChannelSequence\}`\)/);
  assert.match(edit, /liveEditChannelSequence \+= 1/);
  assert.match(edit, /channel\(`live-edit-listings-\$\{liveEditChannelSequence\}`\)/);
});
