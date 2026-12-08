import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const button = await readFile(new URL('../src/components/ModuleHomeBackButton.tsx', import.meta.url), 'utf8');
const crafto = await readFile(new URL('../src/components/CraftoTopServicesBar.tsx', import.meta.url), 'utf8');
const airbnb = await readFile(new URL('../src/components/AirbnbIndiaExperience.tsx', import.meta.url), 'utf8');
const stays = await readFile(new URL('../src/components/HotelsStayExperience.tsx', import.meta.url), 'utf8');
const pg = await readFile(new URL('../src/components/PGSectionExperience.tsx', import.meta.url), 'utf8');
const movies = await readFile(new URL('../src/components/MoviesShowtimes.tsx', import.meta.url), 'utf8');
const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');

test('Home back keeps a visible Home label on every breakpoint', () => {
  assert.match(button, /MODULE_HOME_BACK_NAME = 'Back to Home'/);
  assert.match(button, /MODULE_HOME_BACK_LABEL = 'Home'/);
  assert.match(button, /<span>\{MODULE_HOME_BACK_LABEL\}<\/span>/);
  assert.doesNotMatch(button, /hidden sm:inline/);
});

test('stay and the shared chrome render the named Home back', () => {
  for (const source of [crafto, airbnb, stays, pg, movies, app]) {
    assert.match(source, /ModuleHomeBackButton/);
  }
  assert.doesNotMatch(crafto, /hidden sm:inline">Home Hub/);
});
