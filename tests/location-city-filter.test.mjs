import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { filterListingsByCity, filterListingsByLocation, isOpenLocationFilter } from '../src/lib/locationCityFilter.ts';

const listings = [
  { id: 'pg', module: 'PGs', location: { city: 'Hyderabad' } },
  { id: 'class', module: 'Classes', location: { city: 'Hyderabad' } },
  { id: 'hall', module: 'Halls', location: { city: 'Hyderabad' } },
  { id: 'service', module: 'Services', location: { city: 'Hyderabad' } },
  { id: 'stay', module: 'Stays', location: { city: 'Hyderabad' } },
  { id: 'movie', module: 'Movies', location: { city: 'Hyderabad' } },
  { id: 'other-city', module: 'PGs', location: { city: 'Bengaluru' } },
];

test('common city filter preserves all six modules and excludes other-city listings', () => {
  const visible = filterListingsByCity(listings, 'Hyderabad');
  assert.deepEqual(new Set(visible.map((item) => item.module)), new Set(['PGs', 'Classes', 'Halls', 'Services', 'Stays', 'Movies']));
  assert.equal(visible.some((item) => item.id === 'other-city'), false);
});

test('All Cities and legacy All Locations values do not apply a city filter', () => {
  assert.equal(filterListingsByCity(listings, 'All Cities').length, listings.length);
  assert.equal(filterListingsByCity(listings, 'All Locations').length, listings.length);
  assert.equal(filterListingsByCity(listings, 'All India').length, listings.length);
  assert.equal(isOpenLocationFilter('All Cities'), true);
  assert.equal(isOpenLocationFilter('Hyderabad'), false);
});

test('location picker reset clears persisted city and shows All Cities', () => {
  const selector = readFileSync(new URL('../src/components/LocationSelector.tsx', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.match(selector, /export const ALL_CITIES_LOCATION/);
  assert.match(selector, /Reset location to All Cities/);
  assert.match(selector, /openCityAreas/);
  assert.match(selector, /Hyderabad → Kukatpally/);
  assert.match(selector, /persistLocation\(null\)/);
  assert.match(selector, /onSelect\(ALL_CITIES_LOCATION\)/);
  assert.match(app, /isOpenLocationFilter\(loc\.city\) \|\| loc\.kind === 'all'/);
  assert.match(app, /persistLocation\(null\)/);
  assert.match(app, /setSelectedCity\('All Cities'\)/);
  assert.match(app, /const sharedSelectedCity = isOpenLocationFilter\(selectedCity\) \? 'All Cities' : selectedCity\.trim\(\)/);
});

test('a selected city with no matching rows stays empty', () => {
  assert.deepEqual(filterListingsByCity(listings, 'Visakhapatnam'), []);
});

test('PIN and area filters keep only real matching listings', () => {
  const detailed = [
    { id: 'pg', module: 'PGs', location: { city: 'Hyderabad', area: 'Madhapur', pincode: '500081' } },
    { id: 'stay', module: 'Stays', location: { city: 'Hyderabad', area: 'Banjara Hills', pincode: '500034' } },
  ];
  assert.deepEqual(filterListingsByLocation(detailed, { pincode: '500081' }).map((item) => item.id), ['pg']);
  assert.deepEqual(filterListingsByLocation(detailed, { area: 'Madhapur' }).map((item) => item.id), ['pg']);
  assert.deepEqual(
    filterListingsByLocation(detailed, { city: 'Hyderabad', area: 'Kukatpally / KPHB' }).map((item) => item.id),
    [],
  );
  assert.deepEqual(
    filterListingsByLocation(
      [...detailed, { id: 'hall', module: 'Halls', location: { city: 'Hyderabad', area: 'Kukatpally, KPHB Colony' } }],
      { city: 'Hyderabad', area: 'Kukatpally / KPHB' },
    ).map((item) => item.id),
    ['hall'],
  );
});
