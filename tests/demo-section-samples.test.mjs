import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

test('demo bookable cards are removed from the customer UI', () => {
  const app = source('src/App.tsx');
  assert.doesNotMatch(app, /DemoBookableCard/);
  assert.doesNotMatch(app, /demoCardSection/);
  assert.doesNotMatch(app, /DEMO_BOOKABLE_CARDS/);
  assert.equal(existsSync(path.join(ROOT, 'src/components/demoBooking/DemoBookableCard.tsx')), false);
  assert.equal(existsSync(path.join(ROOT, 'src/components/demoBooking/demoBookableData.ts')), false);
});

test('PG and Classes surfaces do not inject demo filler cards', () => {
  const pg = source('src/components/PGSectionExperience.tsx');
  const carousel = source('src/components/classes/ClassesListingCarousel.tsx');
  const shelves = source('src/components/classes/classesShelfCatalog.ts');
  assert.doesNotMatch(pg, /DEMO_PG_LISTINGS/);
  assert.doesNotMatch(carousel, /Sample preview/);
  assert.doesNotMatch(carousel, /SampleCard/);
  assert.doesNotMatch(shelves, /sampleCards/);
});
