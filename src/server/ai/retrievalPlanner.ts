import type { RagListing } from './multiAgentRag';

/**
 * Query planning for retrieval: normalise, expand Telugu/English marketplace
 * vocabulary and synonyms, and decide whether a weak result deserves a single
 * bounded rewrite. Deterministic and offline.
 */

export interface RetrievalPlan {
  originalQuery: string;
  rewrittenQuery: string;
  expansionTerms: string[];
  language: 'en' | 'te';
  changed: boolean;
}

const TELUGU_TERMS: Record<string, string> = {
  హాల్: 'function hall',
  హాళ్ళు: 'function halls',
  పీజీ: 'pg hostel',
  హాస్టల్: 'hostel',
  క్లాస్: 'class course',
  కోర్సు: 'course',
  స్టే: 'stay hotel',
  హోటల్: 'hotel',
  సర్వీస్: 'service',
  సేవలు: 'services',
  ధర: 'price',
  ఖర్చు: 'cost',
  బడ్జెట్: 'budget',
  దగ్గర: 'near',
  ప్రాంతం: 'area locality',
  నగరం: 'city',
  విజయవాడ: 'Vijayawada',
  హైదరాబాద్: 'Hyderabad',
  గది: 'room',
  రద్దు: 'cancellation policy',
  రీఫండ్: 'refund policy',
  బుకింగ్: 'booking',
  అందుబాటు: 'availability',
};

const SYNONYMS: Record<string, string[]> = {
  pg: ['hostel', 'paying guest'],
  hostel: ['pg'],
  hall: ['venue', 'banquet', 'function hall'],
  venue: ['hall', 'banquet'],
  class: ['course', 'tuition', 'coaching'],
  course: ['class', 'training'],
  stay: ['hotel', 'homestay', 'resort'],
  hotel: ['stay', 'resort'],
  service: ['services', 'provider'],
  cheap: ['affordable', 'budget'],
  affordable: ['cheap', 'budget'],
};

function stripControl(query: string): string {
  return String(query || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 800);
}

export function buildRetrievalPlan(input: {
  query: string;
  language?: 'en' | 'te';
  filters?: Record<string, unknown>;
}): RetrievalPlan {
  const original = stripControl(input.query);
  const expansions = new Set<string>();
  let text = original;

  for (const [telugu, english] of Object.entries(TELUGU_TERMS)) {
    if (text.includes(telugu)) {
      expansions.add(english);
      text = text.split(telugu).join(` ${english} `);
    }
  }

  const words = text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  for (const word of words) {
    for (const synonym of SYNONYMS[word] ?? []) expansions.add(synonym);
  }

  const filterTerms = [
    input.filters?.city,
    input.filters?.area,
    input.filters?.sectionType,
    input.filters?.categoryId,
  ].filter((value): value is string => typeof value === 'string' && value.trim().length > 0);

  const rewritten = [text, ...expansions, ...filterTerms]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 800);

  return {
    originalQuery: original,
    rewrittenQuery: rewritten || original,
    expansionTerms: [...expansions].slice(0, 12),
    language: input.language === 'te' ? 'te' : 'en',
    changed: rewritten !== original,
  };
}

const STRONG_RELEVANCE = 0.75;

/** Retrieval is considered weak when nothing relevant survived the filters. */
export function isWeakRetrieval(candidates: RagListing[], minimumRelevance = STRONG_RELEVANCE): boolean {
  if (candidates.length === 0) return true;
  return !candidates.some((candidate) => (candidate.relevanceScore ?? 0) >= minimumRelevance);
}

export function topRelevance(candidates: RagListing[]): number {
  return candidates.reduce((best, candidate) => Math.max(best, candidate.relevanceScore ?? 0), 0);
}

/** Deduplicate by listing id, keeping the highest-relevance record. */
export function dedupeCandidates(candidates: RagListing[]): RagListing[] {
  const byId = new Map<string, RagListing>();
  for (const candidate of candidates) {
    const existing = byId.get(candidate.id);
    if (!existing || (candidate.relevanceScore ?? 0) > (existing.relevanceScore ?? 0)) {
      byId.set(candidate.id, candidate);
    }
  }
  return [...byId.values()];
}

/** Metadata/status gate applied after retrieval, before agents see the data. */
export function filterEligibleCandidates(candidates: RagListing[]): RagListing[] {
  return candidates.filter((candidate) => candidate.published !== false && candidate.id.length > 0);
}
