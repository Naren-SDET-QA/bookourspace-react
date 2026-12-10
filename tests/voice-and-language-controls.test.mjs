import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('header keeps voice search and language on hub and compact module chrome', async () => {
  const translations = await readFile(new URL('../src/utils/translations.ts', import.meta.url), 'utf8');
  const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const crafto = await readFile(new URL('../src/components/CraftoTopServicesBar.tsx', import.meta.url), 'utf8');
  const modal = await readFile(new URL('../src/components/VoiceSearchModal.tsx', import.meta.url), 'utf8');
  const profile = await readFile(new URL('../src/components/ProfileScreen.tsx', import.meta.url), 'utf8');

  assert.match(translations, /export function persistAppLanguage/);
  assert.match(translations, /export function readStoredAppLanguage/);
  assert.match(translations, /isAppLanguage\(saved\)/);

  assert.match(app, /readStoredAppLanguage/);
  assert.match(app, /applyAppLanguage/);
  assert.match(app, /onChangeLang=\{applyAppLanguage\}/);
  assert.match(app, /aria-label="Select Language"/);
  assert.match(app, /aria-label="Search by voice"/);
  assert.match(app, /homeEnhancementsReady \? \(/);

  assert.match(crafto, /compactChrome && \([\s\S]*aria-label="Search by voice"/);
  assert.match(crafto, /Language Switcher/);
  assert.doesNotMatch(crafto, /hidden md:flex items-center gap-1 bg-white dark:bg-\[#17133A\] px-2\.5 py-1\.5 rounded-full border[\s\S]*Select Language/);
  assert.match(crafto, /aria-label="Select Language"/);

  assert.match(modal, /z-\[220\]/);
  assert.match(profile, /allIndianLanguages/);
});
