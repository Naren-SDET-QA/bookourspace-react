import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { hashForClassesRoute, parseClassesRoute } from '../src/lib/classesRoute.ts';

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('Classes hashes keep style and subsection inside Classes', () => {
  assert.deepEqual(parseClassesRoute('#classes'), { style: 'style4', group: 'All' });
  assert.deepEqual(parseClassesRoute('#classes/style1'), { style: 'cards', group: 'All' });
  assert.deepEqual(parseClassesRoute('#classes/cards'), { style: 'cards', group: 'All' });
  assert.deepEqual(parseClassesRoute('#classes/style2'), { style: 'timetable', group: 'All' });
  assert.deepEqual(parseClassesRoute('#classes/timetable'), { style: 'timetable', group: 'All' });
  assert.deepEqual(parseClassesRoute('#classes/style3'), { style: 'style3', group: 'All' });
  assert.deepEqual(parseClassesRoute('#classes/style4'), { style: 'style4', group: 'All' });
  assert.deepEqual(parseClassesRoute('#classes/style5'), { style: 'style5', group: 'All' });
  assert.deepEqual(parseClassesRoute('#classes/academic-education'), { style: null, group: 'academic-education' });
  assert.deepEqual(parseClassesRoute('#classes/style1/personal-hobbies'), { style: 'cards', group: 'personal-hobbies' });
  assert.equal(parseClassesRoute('#pg/style1'), null);
  assert.equal(parseClassesRoute('#services'), null);
});

test('Classes hash builder never writes PG, Halls, Services, Stay or Movies', () => {
  assert.equal(hashForClassesRoute('style4', 'All'), 'classes/style4');
  assert.equal(hashForClassesRoute('style4', 'academic-education'), 'classes/academic-education');
  assert.equal(hashForClassesRoute('cards', 'All'), 'classes/style1');
  assert.equal(hashForClassesRoute('cards', 'academic-education'), 'classes/style1/academic-education');
  assert.equal(hashForClassesRoute('timetable', 'competitive-exams'), 'classes/style2/competitive-exams');
  assert.equal(hashForClassesRoute('style3', 'personal-hobbies'), 'classes/style3/personal-hobbies');
  assert.equal(hashForClassesRoute('style5', 'All'), 'classes/style5');
  assert.equal(hashForClassesRoute('style5', 'academic-education'), 'classes/style5/academic-education');
  for (const hash of [
    hashForClassesRoute('cards', 'All'),
    hashForClassesRoute('style4', 'academic-education'),
    hashForClassesRoute('style3', 'professional-career'),
  ]) {
    assert.match(hash, /^classes/);
    assert.doesNotMatch(hash, /pg|venues|halls|services|stays|movies/);
  }
});

test('rail shorts open the matching Classes section', () => {
  const explorer = source('src/components/classes/AcademicStreamExplorer.tsx');
  assert.match(explorer, /export function classMainSectionForRailShort/);
  assert.match(explorer, /Personal: 'personal-hobbies'/);
  assert.match(explorer, /Professional: 'professional-career'/);
  assert.match(explorer, /Competitive: 'competitive-exams'/);
  assert.match(explorer, /return 'academic-education'/);
});

test('subsection hashes keep the current style instead of falling back to the published style', () => {
  const experience = source('src/components/ClassesTimingsExperience.tsx');
  assert.match(experience, /if \(parsed\?\.style\) \{\s*setActiveStyle\(parsed\.style\);/);
  assert.match(experience, /if \(parsed\?\.group && parsed\.group !== 'All'\) return;/);
});

test('every Classes style stays selectable and the admission rail is not style-gated', () => {
  const experience = source('src/components/ClassesTimingsExperience.tsx');
  const tabs = source('src/components/sectionStyle/SectionStyleTabs.tsx');
  assert.match(experience, /count=\{5\}/);
  assert.match(experience, /<Style1Cards/);
  assert.match(experience, /<ClassesAdmissionRail/);
  assert.match(experience, /hashForClassesRoute\(next, style4Group\), 'push'/);
  assert.match(tabs, /Style 1/);
  assert.match(tabs, /Style 4/);
  assert.doesNotMatch(experience, /if \(next !== 'style4'\) setStyle4Group\('All'\)/);
});
