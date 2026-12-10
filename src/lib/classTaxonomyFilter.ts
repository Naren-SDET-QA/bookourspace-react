import { classCategories } from '../data/moduleCategories';
import type { CourseListing } from '../data/classesTimingsData';

const ALL = 'all';

/** Demo listing `category` labels that map onto a class-* id. */
const COURSE_CATEGORY_TO_CLASS_ID: Record<string, string> = {
  academic: 'class-academic',
  'competitive exams': 'class-govtexams',
  'professional & it': 'class-software',
  'it & software': 'class-software',
  languages: 'class-languages',
  'arts & music': 'class-arts',
  'sports & fitness': 'class-fitness',
  kids: 'class-kids',
  driving: 'class-driving',
  healthcare: 'class-healthcare',
  business: 'class-business',
  corporate: 'class-corporate',
  technical: 'class-technical',
  agriculture: 'class-agriculture',
  'community skills': 'class-community-skills',
  'life skills': 'class-life-skills',
};

const STOP = new Set([
  'and', 'the', 'for', 'with', 'from', 'classes', 'class', 'course', 'courses',
  'training', 'coaching', 'syllabus', 'exams', 'exam', 'full', 'stack',
]);

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9+]+/g, ' ').trim();
}

function distinctiveTokens(value: string): string[] {
  return normalize(value)
    .split(/\s+/)
    .filter((token) => token.length > 2 && !STOP.has(token));
}

function taxonomyIdFromSubcategoryName(name: string): string | undefined {
  const needle = normalize(name);
  if (!needle) return undefined;
  for (const category of classCategories) {
    if (category.subcategories.some((sub) => normalize(sub.en) === needle)) {
      return category.id;
    }
  }
  return undefined;
}

export function resolveClassTaxonomyId(course: {
  taxonomyId?: string;
  category?: string;
  subcategory?: string;
}): string | undefined {
  if (course.taxonomyId?.startsWith('class-')) return course.taxonomyId;
  const category = (course.category || '').trim();
  if (category.startsWith('class-')) return category;
  const byName = classCategories.find((entry) => entry.name.toLowerCase() === category.toLowerCase());
  if (byName) return byName.id;
  const mapped = COURSE_CATEGORY_TO_CLASS_ID[category.toLowerCase()];
  if (mapped) return mapped;
  return taxonomyIdFromSubcategoryName(category) || taxonomyIdFromSubcategoryName(course.subcategory || '');
}

export function courseMatchesSubcategory(
  course: { subcategory?: string; category?: string; title?: string },
  subcategory: string,
): boolean {
  if (!subcategory || subcategory === ALL) return true;
  const target = normalize(subcategory);
  const fields = [course.subcategory, course.category, course.title].filter(Boolean) as string[];
  for (const field of fields) {
    const value = normalize(field);
    if (value === target || value.includes(target) || target.includes(value)) return true;
  }
  const tokens = distinctiveTokens(subcategory);
  if (tokens.length === 0) return false;
  const blob = fields.map(normalize).join(' ');
  return blob.includes(tokens[0]);
}

export function courseMatchesClassTaxonomy(
  course: CourseListing,
  categoryId: string,
  subcategory: string,
): boolean {
  const wantCategory = categoryId && categoryId !== ALL ? categoryId : '';
  const wantSub = subcategory && subcategory !== ALL ? subcategory : '';
  if (!wantCategory && !wantSub) return true;

  if (wantCategory) {
    const resolved = resolveClassTaxonomyId(course);
    if (resolved) {
      if (resolved !== wantCategory) return false;
    } else {
      const catalog = classCategories.find((entry) => entry.id === wantCategory);
      if (!catalog) return true;
      const hay = `${course.category} ${course.subcategory || ''} ${course.title}`.toLowerCase();
      const named = hay.includes(catalog.name.toLowerCase());
      const inSubs = catalog.subcategories.some((sub) => hay.includes(normalize(sub.en).slice(0, 12)));
      if (!named && !inSubs) return false;
    }
  }

  return courseMatchesSubcategory(course, wantSub);
}

export const CLASS_TAXONOMY_ALL = ALL;
