import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
const login = await readFile(new URL('../src/components/SimpleLoginPage.tsx', import.meta.url), 'utf8');
const pgDekho = await readFile(new URL('../src/components/PGDekhoExperience.tsx', import.meta.url), 'utf8');

test('closing a module does not restore a sibling module such as Movies', () => {
  assert.doesNotMatch(app, /setActiveMarketSection\(returnSectionAfterPGRef/);
  assert.doesNotMatch(app, /setActiveMarketSection\(returnSectionAfterStayRef/);
  assert.doesNotMatch(app, /setActiveMarketSection\(returnSectionAfterServicesRef/);
  assert.doesNotMatch(app, /returnSectionAfterPGRef/);
  assert.doesNotMatch(app, /hotel_stay' && !isHotelsStayExperienceOpen/);
});

test('module selection pins an isolated hash and empty hash leaves Movies', () => {
  assert.match(app, /pinSectionRoute\(hashForMarketSection\(section\), 'push'\)/);
  assert.match(app, /prev === 'movies' \? 'pg_hostels' : prev/);
  assert.match(app, /clearSectionHash = \(\) => \{\s*pinSectionRoute\('', 'replace'\)/s);
});

test('login and PG nested back stay on their own module', () => {
  assert.doesNotMatch(login, /window\.location\.hash = '#stays'/);
  assert.match(pgDekho, /goTo\('#pg'\)/);
  assert.doesNotMatch(pgDekho, /goTo\('#pg\/search'\)/);
});
