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
  assert.match(app, /if \(raw === 'cards' \|\| raw === '1' \|\| raw === 'style1'\) return \{ \.\.\.base, classes: 'cards' \}/);
  assert.match(app, /raw === 'style4' \|\| raw === '4'/);
  assert.match(app, /classes: classesRouteStyle/);
});

test('the admin style panel locks PG and leaves Classes switchable', () => {
  const admin = source('src/components/AdminDashboard.tsx');
  assert.match(admin, /PG is locked to Style 3/);
  assert.equal((admin.match(/Style 1 &amp; 2 disabled/g) || []).length, 1);
  assert.match(admin, /BookOurSpace Stay[\s\S]{0,500}\[['"]old['"], 'Style 1'\]/);
  assert.match(admin, /BookOurSpace Classes[\s\S]{0,500}\[['"]cards['"], 'Style 1'\][\s\S]{0,200}\[['"]style4['"], 'Style 4'\]/);
  assert.match(admin, /BookOurSpace Venues[\s\S]{0,500}Style 1 &amp; 3 disabled/);
});
