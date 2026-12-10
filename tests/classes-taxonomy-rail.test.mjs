import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('dedicated Classes mounts the classCategories ribbon with subcategories', () => {
  const experience = source('src/components/ClassesTimingsExperience.tsx');
  const rail = source('src/components/classes/ClassesTaxonomyRail.tsx');
  const five = source('src/components/classes/ClassesStyleFive.tsx');

  assert.match(experience, /ClassesTaxonomyRail/);
  assert.match(experience, /taxonomyId: listing.categoryId.startsWith\('class-'\)/);
  assert.match(experience, /courseMatchesClassTaxonomy/);
  assert.match(rail, /data-testid="classes-taxonomy-rail"/);
  assert.match(rail, /All Courses/);
  assert.match(rail, /classCategories\.map/);
  assert.match(rail, /selected\.subcategories\.map/);
  assert.match(rail, /aria-label=\{`\$\{selected\.name\} subcategories`\}/);
  assert.doesNotMatch(five, /Browse classes/);
  // Style 5 renders the compact shortcut chip row instead of a second taxonomy
  // ribbon, so the page has one category header rather than two.
  assert.doesNotMatch(five, /ClassesTaxonomyRail/);
  assert.match(five, /data-testid="classes-style5-shortcuts"/);
  assert.match(five, /onSelectTaxonomy/);
});
