import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('PG, Halls and Stay expose every style while Classes stays Style 5', () => {
  const pg = source('src/components/PGSectionExperience.tsx');
  const classes = source('src/components/ClassesTimingsExperience.tsx');
  const app = source('src/App.tsx');
  assert.match(pg, /style === 'style1' \? 'old'/);
  assert.doesNotMatch(classes, /<SectionStyleTabs/);
  assert.match(classes, /setActiveStyle\('style5'\)/);
  assert.match(app, /label="PG display style"/);
  assert.match(app, /label="Halls display style"/);
});

test('the public hash honours PG and Halls styles', () => {
  const app = source('src/App.tsx');
  assert.match(app, /pg: style === 1 \? 'style1' : style === 2 \? 'style2' : 'style3'/);
  assert.match(app, /venues: style === 1 \? 'showcase' : style === 2 \? 'agenda' : 'style3'/);
  assert.match(app, /if \(section === 'services'\) return \{ \.\.\.base, services: 'triangle' \}/);
  assert.match(app, /parseClassesRoute/);
});

test('the admin style panel enables PG, Halls, Stay, Movies and Classes', () => {
  const admin = source('src/components/AdminDashboard.tsx');
  assert.match(admin, /Services stays locked to Style 2/);
  assert.doesNotMatch(admin, /Style 1 &amp; 2 disabled/);
  assert.match(admin, /BookOurSpace Stay[\s\S]{0,500}\[['"]old['"], 'Style 1'\]/);
  assert.match(admin, /BookOurSpace Classes[\s\S]{0,500}\[['"]cards['"], 'Style 1'\][\s\S]{0,280}\[['"]style5['"], 'Style 5'\]/);
  assert.match(admin, /BookOurSpace Venues[\s\S]{0,600}\['showcase', 'Style 1'\]/);
  assert.match(admin, /BookOurSpace Services[\s\S]{0,400}Style 1 &amp; 3 disabled/);
  assert.match(admin, /BookOurSpace Movies[\s\S]{0,600}\['style4', 'Style 4'\]/);
});
