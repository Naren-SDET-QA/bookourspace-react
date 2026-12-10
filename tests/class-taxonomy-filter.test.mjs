import assert from 'node:assert/strict';
import test from 'node:test';
import { classCategories } from '../src/data/moduleCategories.ts';
import {
  courseMatchesClassTaxonomy,
  courseMatchesSubcategory,
  resolveClassTaxonomyId,
} from '../src/lib/classTaxonomyFilter.ts';

test('resolves marketplace class-* ids and subcategory names', () => {
  assert.equal(resolveClassTaxonomyId({ taxonomyId: 'class-software' }), 'class-software');
  assert.equal(resolveClassTaxonomyId({ category: 'Java & Spring Boot full stack' }), 'class-software');
  assert.equal(resolveClassTaxonomyId({ category: 'Academic' }), 'class-academic');
  assert.equal(resolveClassTaxonomyId({ category: 'IT & Software' }), 'class-software');
  assert.equal(resolveClassTaxonomyId({ category: 'Competitive Exams' }), 'class-govtexams');
  assert.equal(resolveClassTaxonomyId({ category: 'Yoga & Fitness' }), 'class-fitness');
});

test('filters listings by class category and subcategory', () => {
  const java = {
    id: '1',
    title: 'Java & Spring Boot',
    category: 'Java & Spring Boot full stack',
    taxonomyId: 'class-software',
    subcategory: 'Java & Spring Boot full stack',
  };
  const python = {
    id: '2',
    title: 'Python programming',
    category: 'Python & Django programming',
    taxonomyId: 'class-software',
    subcategory: 'Python & Django programming',
  };
  const cbse = {
    id: '3',
    title: 'CBSE tuition',
    category: 'CBSE syllabus coaching',
    taxonomyId: 'class-academic',
    subcategory: 'CBSE syllabus coaching',
  };
  const demoIt = {
    id: '4',
    title: 'Full Stack Web Development',
    category: 'IT & Software',
  };

  assert.equal(courseMatchesClassTaxonomy(java, 'all', 'all'), true);
  assert.equal(courseMatchesClassTaxonomy(java, 'class-software', 'all'), true);
  assert.equal(courseMatchesClassTaxonomy(cbse, 'class-software', 'all'), false);
  assert.equal(courseMatchesClassTaxonomy(java, 'class-software', 'Java & Spring Boot full stack'), true);
  assert.equal(courseMatchesClassTaxonomy(python, 'class-software', 'Java & Spring Boot full stack'), false);
  assert.equal(courseMatchesClassTaxonomy(demoIt, 'class-software', 'all'), true);
  assert.equal(courseMatchesClassTaxonomy(demoIt, 'class-software', 'Java & Spring Boot full stack'), false);
  assert.equal(courseMatchesSubcategory(cbse, 'CBSE syllabus coaching'), true);
});

test('classCategories still supply the screenshot ribbon labels', () => {
  const names = classCategories.map((entry) => entry.name);
  for (const name of [
    'Academic',
    'Government Exams',
    'Software & IT',
    'AI & Emerging Tech',
    'Government Skills',
    'Languages',
    'Music',
    'Dance',
    'Yoga & Fitness',
  ]) {
    assert.ok(names.includes(name), `missing ribbon category ${name}`);
  }
  const academic = classCategories.find((entry) => entry.id === 'class-academic');
  assert.ok(academic.subcategories.some((sub) => sub.en.includes('CBSE')));
});
