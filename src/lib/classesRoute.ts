import { isClassMainSectionId, type ClassMainSectionId } from '../data/classesTaxonomy';
import { parseMarketHash } from './marketplaceRoute';
import type { ClassesStyle } from './sectionStyleSettings';

export type ClassesGroup = 'All' | ClassMainSectionId;

export interface ClassesRoute {
  /** Null when the hash names a subsection but not a style (keep the current style). */
  style: ClassesStyle | null;
  group: ClassesGroup;
}

const STYLE_BY_SEGMENT: Record<string, ClassesStyle> = {
  cards: 'cards',
  '1': 'cards',
  style1: 'cards',
  timetable: 'timetable',
  '2': 'timetable',
  style2: 'timetable',
  style3: 'style3',
  '3': 'style3',
  style4: 'style4',
  '4': 'style4',
  style5: 'style5',
  '5': 'style5',
};

export function classesStyleNumber(style: ClassesStyle): 1 | 2 | 3 | 4 | 5 {
  return style === 'cards' ? 1 : style === 'timetable' ? 2 : style === 'style3' ? 3 : style === 'style4' ? 4 : 5;
}

export function classesStyleSegment(style: ClassesStyle): string {
  return `style${classesStyleNumber(style)}`;
}

/**
 * Parse `#classes`, `#classes/style2`, `#classes/academic-education`,
 * and `#classes/style1/personal-hobbies`. Style-only hashes clear the group.
 * Subsection-only hashes leave `style` null so a Style 1/2/3 choice is kept.
 */
export function parseClassesRoute(rawHash: string): ClassesRoute | null {
  const { head, rest } = parseMarketHash(rawHash);
  if (head !== 'classes') return null;
  const [first = '', second = ''] = rest.split('/').filter(Boolean);
  if (!first) return { style: 'style4', group: 'All' };
  const style = STYLE_BY_SEGMENT[first] ?? null;
  if (style) {
    return { style, group: isClassMainSectionId(second) ? second : 'All' };
  }
  if (isClassMainSectionId(first)) return { style: null, group: first };
  return { style: null, group: 'All' };
}

/** Hash body (no leading #) that stays inside Classes. */
export function hashForClassesRoute(style: ClassesStyle, group: ClassesGroup = 'All'): string {
  if (style === 'style4' && group !== 'All') return `classes/${group}`;
  if (group === 'All') return `classes/${classesStyleSegment(style)}`;
  return `classes/${classesStyleSegment(style)}/${group}`;
}
