import assert from 'node:assert/strict';
import test from 'node:test';
import { canonicalizeServicesHash } from '../src/lib/marketplaceRoute.ts';
import {
  findItemNameForSlug,
  hashForServicesRoute,
  isServicesCategoryId,
  parseServicesRoute,
  slugifyServiceItem,
  triangleCategoryFromMarketplaceId,
} from '../src/lib/servicesRoute.ts';

test('category hashes stay on Services and retired styles still fold to the landing page', () => {
  assert.equal(canonicalizeServicesHash('#services/cleaning'), 'services/cleaning');
  assert.equal(canonicalizeServicesHash('#services/painting/full-home-painting'), 'services/painting/full-home-painting');
  assert.equal(canonicalizeServicesHash('#services/triangle'), 'services');
  assert.equal(canonicalizeServicesHash('#services/old/cleaning'), 'services/cleaning');
  assert.equal(canonicalizeServicesHash('#services/human-help'), 'services/human-help');
  assert.equal(canonicalizeServicesHash('#services/orders'), 'services/orders');
});

test('parse and build Services category pages', () => {
  assert.deepEqual(parseServicesRoute('#services'), {
    page: 'home', category: null, itemSlug: null, providerId: null,
  });
  assert.deepEqual(parseServicesRoute('#services/painting'), {
    page: 'categories', category: 'painting', itemSlug: null, providerId: null,
  });
  assert.deepEqual(parseServicesRoute('#services/more'), {
    page: 'categories', category: 'cleaning', itemSlug: null, providerId: null,
  });
  assert.equal(parseServicesRoute('#services/cleaning/bathroom-cleaning')?.page, 'item');
  assert.equal(parseServicesRoute('#services/cleaning/bathroom-cleaning/p-c1')?.page, 'provider');
  assert.equal(parseServicesRoute('#services/human-help')?.page, 'helper');
  assert.equal(parseServicesRoute('#services/orders')?.page, 'orders');
  assert.equal(parseServicesRoute('#classes/style4'), null);
  assert.equal(isServicesCategoryId('village'), true);
  assert.equal(isServicesCategoryId('triangle'), false);
  assert.equal(triangleCategoryFromMarketplaceId('cat-1'), 'cleaning');
  assert.equal(triangleCategoryFromMarketplaceId('srv-electrician'), 'handyman');
  assert.equal(triangleCategoryFromMarketplaceId('painting'), 'painting');
  assert.equal(hashForServicesRoute({ page: 'home', category: null, itemSlug: null, providerId: null }), 'services');
  assert.equal(hashForServicesRoute({ page: 'categories', category: 'milk', itemSlug: null, providerId: null }), 'services/milk');
  assert.equal(
    hashForServicesRoute({ page: 'item', category: 'cleaning', itemSlug: 'Bathroom cleaning', providerId: null }),
    'services/cleaning/bathroom-cleaning',
  );
  assert.equal(
    hashForServicesRoute({ page: 'helper', category: null, itemSlug: null, providerId: null }),
    'services/human-help',
  );
});

test('item slugs round-trip display names from the category catalog', () => {
  assert.equal(slugifyServiceItem('Bathroom cleaning'), 'bathroom-cleaning');
  const groups = {
    cleaning: [{ items: ['Bathroom cleaning', 'Kitchen Cleaning'] }],
  };
  assert.equal(findItemNameForSlug(groups, 'cleaning', 'bathroom-cleaning'), 'Bathroom cleaning');
  assert.equal(findItemNameForSlug(groups, 'cleaning', 'kitchen-cleaning'), 'Kitchen Cleaning');
  assert.equal(findItemNameForSlug(groups, 'cleaning', 'nope'), null);
});
