import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('Style 4 admissions marketplace is wired into live Classes', () => {
  const experience = source('src/components/ClassesTimingsExperience.tsx');
  const app = source('src/App.tsx');
  const settings = source('src/lib/sectionStyleSettings.ts');
  const four = source('src/components/classes/ClassesStyleFour.tsx');
  const explorer = source('src/components/classes/AcademicStreamExplorer.tsx');

  assert.match(experience, /import \{ ClassesStyleFour, Style1Cards \}/);
  assert.match(experience, /activeStyle === 'style4'/);
  assert.match(experience, /<ClassesStyleFour/);
  assert.match(experience, /count=\{5\}/);
  assert.match(settings, /classes: 'style4'/);
  assert.match(settings, /'style4'/);
  assert.match(app, /parseClassesRoute/);
  assert.match(four, /label: 'Admissions'/);
  assert.match(four, /onCategory\('academic-education'\)/);
  assert.match(four, /AcademicStreamExplorer/);
  assert.match(explorer, /aria-label="Academic categories"/);
  assert.match(explorer, /overflow-x-auto/);
  assert.match(explorer, /md:flex-col/);
});

test('Style 4 subsection Back stays inside Classes', () => {
  const experience = source('src/components/ClassesTimingsExperience.tsx');
  const four = source('src/components/classes/ClassesStyleFour.tsx');
  assert.match(experience, /hashForClassesRoute/);
  assert.match(experience, /closeSubsection/);
  assert.match(experience, /group=\{style4Group\}/);
  assert.match(four, /onCategory\('All'\)/);
  assert.match(four, /All courses/);
});
