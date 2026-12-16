import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const hero = await readFile(new URL('../src/components/MarketplaceHero.tsx', import.meta.url), 'utf8');
const hub = await readFile(new URL('../src/components/SuperAppBentoHomeHub.tsx', import.meta.url), 'utf8');

test('marketplace hero uses live counts and real media only', async () => {
  assert.match(hero, /listingCount/);
  assert.match(hero, /verifiedListingCount/);
  assert.match(hero, /heroImage/);
  assert.doesNotMatch(hero, /Real listing media/);
  assert.doesNotMatch(hero, /realMedia/);
  assert.doesNotMatch(hero, /unsplash|priceTag|\$\d|₹\d/);
  for (const hallSurface of ['HallsMandapExperience.tsx', 'VenueAgendaView.tsx', 'VenueDetailModal.tsx']) {
    const source = await readFile(new URL(`../src/components/${hallSurface}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /Real listing media|realMedia/i);
  }
});

test('Bento hub mounts the live-data hero without changing module navigation', () => {
  assert.match(hub, /<MarketplaceHero/);
  assert.match(hub, /onExplore=\{\(\) => onSelectCategoryAndAdvance\('pg_hostels', 'all'\)\}/);
  assert.match(hub, /onSelectCategoryAndAdvance/);
});

test('hero is addressable and sits above sharedHeader', () => {
  assert.match(hero, /data-testid="marketplace-hero"/);
  const heroIdx = hub.indexOf('<MarketplaceHero');
  const headerIdx = hub.indexOf('{sharedHeader');
  assert.ok(heroIdx >= 0, 'hub must render MarketplaceHero');
  assert.ok(headerIdx >= 0, 'hub must keep sharedHeader');
  assert.ok(heroIdx < headerIdx, 'hero must render above sharedHeader');
});

