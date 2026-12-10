import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { hashForClassesRoute, parseClassesRoute } from '../src/lib/classesRoute.ts';

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('Style 5 is an image-first Classes layout on its own hash', () => {
  const experience = source('src/components/ClassesTimingsExperience.tsx');
  const five = source('src/components/classes/ClassesStyleFive.tsx');
  const settings = source('src/lib/sectionStyleSettings.ts');
  const tabs = source('src/components/sectionStyle/SectionStyleTabs.tsx');

  assert.match(experience, /import \{ ClassesStyleFive \}/);
  assert.match(experience, /<ClassesStyleFive/);
  assert.match(experience, /activeStyle === 'style5'/);
  assert.match(settings, /'style5'/);
  assert.match(tabs, /Style 5/);
  assert.doesNotMatch(experience, /<SectionStyleTabs/);
  assert.match(five, /data-testid="classes-style5"/);
  assert.match(five, /aspect-\[4\/3\]/);
  assert.match(five, /Search by voice/);
  assert.match(five, /Current running batches/);
  assert.match(five, /data-testid="classes-style5-shortcuts"/);
  assert.match(five, /All cities/);
  // The shortcut chip row already covers categories; Style 5 does not mount a
  // second taxonomy ribbon (that was the duplicate header section).
  assert.doesNotMatch(five, /ClassesTaxonomyRail/);
  assert.doesNotMatch(five, /Student Success/);
  assert.doesNotMatch(five, /No brokerage/);
});

test('Style 5 deep links stay inside Classes', () => {
  assert.deepEqual(parseClassesRoute('#classes/style5'), { style: 'style5', group: 'All' });
  assert.deepEqual(parseClassesRoute('#classes/5/personal-hobbies'), { style: 'style5', group: 'personal-hobbies' });
  assert.equal(hashForClassesRoute('style5', 'All'), 'classes/style5');
  assert.equal(hashForClassesRoute('style5', 'professional-career'), 'classes/style5/professional-career');
});
