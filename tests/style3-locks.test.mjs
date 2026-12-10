import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('PG no longer renders the Style 1/2/3 switcher; Classes does', () => {
  const pg = source('src/components/PGSectionExperience.tsx');
  const classes = source('src/components/ClassesTimingsExperience.tsx');
  assert.doesNotMatch(pg, /<SectionStyleTabs/);
  assert.match(classes, /<SectionStyleTabs/);
  assert.match(pg, /PG is locked to Style 3/);
  assert.match(classes, /label="Classes display style"/);
});

test('the public hash cannot re-enable PG Style 1/2 and honours Classes Style 1/2/3', () => {
  const app = source('src/App.tsx');
  assert.match(app, /if \(section === 'pg'\) return \{ \.\.\.base, pg: 'style3' \}/);
  assert.match(app, /if \(section === 'services'\) return \{ \.\.\.base, services: 'triangle' \}/);
  assert.match(app, /parseClassesRoute/);
  assert.match(app, /classesRoute\?\.style/);
});

test('the admin style panel locks PG and leaves Classes switchable', () => {
  const admin = source('src/components/AdminDashboard.tsx');
  assert.match(admin, /PG is locked to Style 3/);
  assert.match(admin, /Services is locked to Style 2/);
  assert.equal((admin.match(/Style 1 &amp; 2 disabled/g) || []).length, 1);
  assert.match(admin, /BookOurSpace Stay[\s\S]{0,500}\[['"]old['"], 'Style 1'\]/);
  assert.match(admin, /BookOurSpace Classes[\s\S]{0,500}\[['"]cards['"], 'Style 1'\][\s\S]{0,280}\[['"]style5['"], 'Style 5'\]/);
  assert.match(admin, /BookOurSpace Venues[\s\S]{0,500}Style 1 &amp; 3 disabled/);
  assert.match(admin, /BookOurSpace Services[\s\S]{0,400}Style 1 &amp; 3 disabled/);
});
