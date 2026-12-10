import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { filterCategoryGroups, findCategoryForQuery, serviceTextMatchesQuery } from '../src/lib/servicesTriangleSearch.ts';

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const sidebar = [
  { id: 'cleaning', label: 'Cleaning & Pest Control' },
  { id: 'appliances', label: 'Appliances & Repair' },
  { id: 'milk', label: 'Milk & Dairy' },
];
const groups = {
  cleaning: [
    { heading: 'CLEANING', items: ['Bathroom cleaning', 'Kitchen Cleaning'] },
    { heading: 'PEST CONTROL', items: ['Pest control'] },
  ],
  appliances: [
    { heading: 'APPLIANCE REPAIR', items: ['Microwave Repair'] },
  ],
  milk: [
    { heading: 'MILK & DAIRY', items: ['Cow Milk'] },
  ],
};

test('WhatsApp search matches the typed substring only', () => {
  assert.equal(serviceTextMatchesQuery('Bathroom cleaning', 'bath'), true);
  assert.equal(serviceTextMatchesQuery('Bathroom cleaning', 'Bathroom'), true);
  assert.equal(serviceTextMatchesQuery('Bathroom cleaning', 'BATHROOM CLEANING'), true);
  assert.equal(serviceTextMatchesQuery('Plumbing', 'Plumber'), false);
  assert.equal(serviceTextMatchesQuery('Plumbing', 'Plumbing'), true);
});

test('search maps spoken or typed queries onto the matching services category', () => {
  assert.equal(findCategoryForQuery('Bathroom cleaning', sidebar, groups), 'cleaning');
  assert.equal(findCategoryForQuery('Microwave Repair', sidebar, groups), 'appliances');
  assert.equal(findCategoryForQuery('Milk & Dairy', sidebar, groups), 'milk');
  assert.equal(findCategoryForQuery('Plumbing', [{ id: 'village', label: 'Village Services' }], { village: [{ heading: 'LOCAL', items: ['Plumbing'] }] }), 'village');
  assert.equal(findCategoryForQuery('Plumber', [{ id: 'village', label: 'Village Services' }], { village: [{ heading: 'LOCAL', items: ['Plumbing'] }] }), null);
  assert.equal(findCategoryForQuery('zzzz-no-such-service', sidebar, groups), null);
  assert.equal(findCategoryForQuery('  ', sidebar, groups), null);
});

test('category filters combine heading chips with the search query', () => {
  const pest = filterCategoryGroups(groups.cleaning, '', 'PEST CONTROL');
  assert.deepEqual(pest.map((g) => g.heading), ['PEST CONTROL']);
  const bath = filterCategoryGroups(groups.cleaning, 'Bathroom', 'all');
  assert.deepEqual(bath[0].items, ['Bathroom cleaning']);
  const empty = filterCategoryGroups(groups.cleaning, 'zzzz', 'all');
  assert.equal(empty.length, 0);
});

test('categories split uses independent overflow panes and a visible selected accent', () => {
  const triangle = source('src/components/HomeTriangleExperience.tsx');
  assert.match(triangle, /data-testid="services-category-rail"/);
  assert.match(triangle, /data-testid="services-category-results"/);
  assert.match(triangle, /overscroll-contain/);
  assert.match(triangle, /data-testid="services-category-accent"/);
  assert.match(triangle, /CATEGORY_ACCENT/);
  assert.match(triangle, /WhatsAppServiceSearch/);
  assert.match(triangle, /data-testid="services-search-icon"/);
  assert.doesNotMatch(triangle, /ModuleHomeBackButton/);
  assert.match(triangle, /bos-services-device-shell/);
  assert.match(triangle, /splitMode \? 'flex min-h-0 flex-1 flex-col overflow-hidden'/);
  assert.match(triangle, /aria-current=\{active \? 'true' : undefined\}/);
  assert.match(triangle, /data-testid="services-search-empty"/);
  assert.match(triangle, /data-testid="services-search-loading"/);
  assert.match(triangle, /data-testid="human-help-my-bookings"/);
  assert.match(triangle, /function itemImage\(/);
  assert.match(triangle, /ITEM_IMAGES/);
  assert.match(triangle, /src=\{itemImage\(item, activeId\)\}/);
  assert.match(triangle, /src=\{tile\.image \|\| itemImage\(tile\.label, tile\.id\)\}/);
  assert.doesNotMatch(triangle, /function itemEmoji\(/);
  assert.doesNotMatch(triangle, /return '🔧'/);
  assert.doesNotMatch(triangle, /emoji: '🔧'/);
  assert.doesNotMatch(triangle, /🧑‍🔧/);
  assert.doesNotMatch(triangle.match(/function CategoryGrid[\s\S]*function BannerCarousel/)?.[0] ?? '', /LayoutGrid/);
  assert.doesNotMatch(triangle, /aria-label="Bottom navigation"/);
  assert.doesNotMatch(triangle, /\{ id: 'orders', label: 'My Orders'/);
  assert.doesNotMatch(
    triangle.match(/function CategoriesView[\s\S]*function ProviderListView/)?.[0] ?? '',
    /flex min-h-full flex-col/,
  );
});

test('app shell height accounts for the global footer and does not nest a second nav', () => {
  const css = source('src/index.css');
  const app = source('src/App.tsx');
  assert.match(css, /--bos-bottom-nav-height:\s*56px/);
  assert.match(css, /--bos-shell-offset/);
  assert.match(css, /\.bos-app-shell-services \{[\s\S]*overflow:\s*visible/);
  assert.match(css, /\.bos-services-device-shell \{[\s\S]*overflow:\s*hidden/);
  assert.match(app, /data-testid="bos-global-bottom-nav"/);
  assert.match(app, /aria-label="Bottom Navigation"/);
});
