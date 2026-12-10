import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
const crafto = await readFile(new URL('../src/components/CraftoTopServicesBar.tsx', import.meta.url), 'utf8');
const triangle = await readFile(new URL('../src/components/HomeTriangleExperience.tsx', import.meta.url), 'utf8');
const classes = await readFile(new URL('../src/components/ClassesTimingsExperience.tsx', import.meta.url), 'utf8');
const movies = await readFile(new URL('../src/components/MoviesShowtimes.tsx', import.meta.url), 'utf8');
const stays = await readFile(new URL('../src/components/HotelsStayExperience.tsx', import.meta.url), 'utf8');
const pg = await readFile(new URL('../src/components/PGSectionExperience.tsx', import.meta.url), 'utf8');

test('venues and movies open as dedicated section pages, not Home listings', () => {
  assert.match(app, /activeSectionExperience === 'venues'/);
  assert.match(app, /<HallsMandapExperience/);
  assert.match(app, /setOpenSection\('venues'\)/);
  assert.match(app, /setOpenSection\('movies'\)/);
  assert.doesNotMatch(app, /4B\. BOOKOURSPACE MOVIES/);
  assert.match(app, /Venues and Movies render as dedicated module pages/);
});

test('category and listing taps open dedicated pages instead of a whole-app loading overlay', () => {
  assert.match(app, /openDedicatedCategoryPage/);
  assert.match(app, /listingDetailOpen/);
  assert.match(app, /aria-label="listing detail"/);
  assert.match(app, /Loading listing…/);
  assert.match(app, /goBackFromModuleChrome/);
  assert.match(app, /requestStayChromeBack/);
  assert.match(app, /goToMarketplaceHub\(\)/);
  assert.doesNotMatch(app, /\{showListingDetailModule && selectedDetailListing \?/);
});

test('module pages use a named Home back on the global header and every section', () => {
  assert.match(crafto, /ModuleHomeBackButton/);
  assert.match(crafto, /compactChrome/);
  assert.match(pg, /ModuleHomeBackButton/);
  assert.doesNotMatch(triangle, /ModuleHomeBackButton/);
  assert.match(classes, /ModuleHomeBackButton/);
  assert.match(movies, /ModuleHomeBackButton/);
  assert.match(stays, /ModuleHomeBackButton/);
  assert.match(app, /ModuleHomeBackButton/);
});
