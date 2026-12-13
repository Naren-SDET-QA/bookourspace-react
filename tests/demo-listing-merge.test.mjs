import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeDemoListings } from '../src/lib/demoListingMerge.ts';

test('demo fixtures fill modules the live feed does not provide', () => {
  const seeded = [
    { id: 'pg-1', categoryId: 'pg' },
    { id: 'class-1', categoryId: 'classes' },
    { id: 'stay-seed', categoryId: 'stays' },
  ];
  const live = Array.from({ length: 28 }, (_, index) => ({ id: `stay-${index}`, categoryId: 'stays' }));

  const merged = mergeDemoListings(seeded, live);

  assert.equal(merged.length, 31);
  assert.ok(merged.some((item) => item.id === 'pg-1'));
  assert.ok(merged.some((item) => item.id === 'class-1'));
  assert.equal(merged.filter((item) => item.categoryId === 'stays').length, 29);
});

test('a live row wins over the seed row with the same id', () => {
  const merged = mergeDemoListings(
    [{ id: 'stay-1', title: 'seed' }],
    [{ id: 'stay-1', title: 'live' }],
  );
  assert.deepEqual(merged, [{ id: 'stay-1', title: 'live' }]);
});

test('an empty live feed keeps the whole demo catalog', () => {
  const seeded = [{ id: 'a' }, { id: 'b' }];
  assert.deepEqual(mergeDemoListings(seeded, []), seeded);
});
