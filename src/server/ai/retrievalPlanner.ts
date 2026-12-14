import type { RagListing } from './multiAgentRag';
import {
  classCategories,
  hotelStayCategories,
  moviesCategories,
  pg29Categories,
  servicesCategories,
  venue12Categories,
} from '../../data/moduleCategories.ts';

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
  ఏసీ: 'ac',
  రిపేర్: 'repair',
  గ్యాస్: 'gas',
  రీఫిల్: 'refill',
  ఫ్రిజ్: 'fridge',
  వాషింగ్: 'washing',
  మెషీన్: 'machine',
  టీవీ: 'tv',
  ఎల్ఈడీ: 'led',
  గీజర్: 'geyser',
  వాటర్: 'water',
  ప్యూరిఫైయర్: 'purifier',
  మైక్రోవేవ్: 'microwave',
  ఓవెన్: 'oven',
  కార్పెంటర్: 'carpenter',
  వుడ్‌వర్క్స్: 'woodworks',
  కబోర్డ్: 'cupboard',
  వార్డ్‌రోబ్: 'wardrobe',
  తలుపులు: 'door',
  తాళాల: 'lock',
  సోఫా: 'sofa',
  ఫర్నిచర్: 'furniture',
  బెడ్: 'bed',
  టేబుల్: 'table',
  హోమ్: 'home',
  డీప్: 'deep',
  క్లీనింగ్: 'cleaning',
  బాత్రూమ్: 'bathroom',
  స్టీమ్: 'steam',
  కిచెన్: 'kitchen',
  చిమ్నీ: 'chimney',
  ఆయిల్: 'oil',
  కార్పెట్: 'carpet',
  షాంపూ: 'shampoo',
  ట్యాంక్: 'tank',
  ఎలక్ట్రీషియన్: 'electrician',
  ఎమర్జెన్సీ: 'emergency',
  ఫ్యాన్: 'fan',
  లైట్ల: 'lights',
  ఫిట్టింగ్: 'fitting',
  ఇన్వర్టర్: 'inverter',
  యూపీఎస్: 'ups',
  బ్యాటరీ: 'battery',
  హౌస్: 'house',
  వైరింగ్: 'wiring',
  బోర్డు: 'board',
  స్విచ్: 'switch',
  సాకెట్: 'socket',
  ప్లంబర్స్: 'plumbers',
  ట్యాప్: 'tap',
  మిక్సర్: 'mixer',
  లీకేజీ: 'leakage',
  పైప్: 'pipe',
  బ్లాకేజీ: 'blockage',
  క్లియరెన్స్: 'clearance',
  డ్రైవర్: 'driver',
  మెకానిక్: 'mechanic',
  ట్యూటర్: 'tutor',
  స్కూల్: 'school',
  అపార్ట్మెంట్: 'apartment',
  ఫ్లాట్: 'flat',
  బెడ్రూమ్: 'bedroom',
  కిరాయి: 'rent',
  అద్దె: 'rent',
  సర్వీసింగ్: 'servicing',
  ఇన్స్టాలేషన్: 'installation',
  మెయింటెనెన్స్: 'maintenance',
  కేటరింగ్: 'catering',
  డెకరేషన్: 'decoration',
  ఫోటోగ్రఫీ: 'photography',
  మ్యూజిక్: 'music',
  డ్యాన్స్: 'dance',
  ట్రావెల్: 'travel',
  హాస్పిటల్: 'hospital',
  క్లినిక్: 'clinic',
  జిమ్: 'gym',
  యోగా: 'yoga',
  బ్యూటీ: 'beauty',
  సెక్యూరిటీ: 'security',
  కార్: 'car',
  బైక్: 'bike',
  టైర్: 'tyre',
  పార్ట్స్: 'parts',
  ట్రాన్స్పోర్ట్: 'transport',
  ప్యాకర్స్: 'packers',
  మూవర్స్: 'movers',
  ట్రైనింగ్: 'training',
  నర్సింగ్: 'nursing',
  ఎగ్జామ్స్: 'exams',
  కోచింగ్: 'coaching',
  విద్యా: 'academic education classes',
  తరగతులు: 'classes courses',
  సబ్జెక్ట్స్: 'subjects',
  పరీక్షలు: 'exams tests',
  పోటీ: 'competitive exams',
  సాఫ్ట్‌వేర్: 'software technology',
  ఐటీ: 'IT technology',
  ప్రోగ్రామింగ్: 'programming development',
  డిజైన్: 'design',
  వివాహ: 'wedding marriage',
  ఫంక్షన్: 'function event',
  వేదికలు: 'venues',
  మండపాలు: 'halls venues',
  బాంక్వెట్: 'banquet hall',
  కమ్యూనిటీ: 'community hall',
  సమావేశ: 'meeting conference',
  విద్యార్థుల: 'students',
  ఉద్యోగుల: 'working professionals',
  పురుషుల: 'men boys',
  మహిళా: 'women girls',
  హాస్టల్స్: 'hostels accommodation',
  పీజీలు: 'pg accommodation',
  నివాసం: 'accommodation stay',
  అపార్ట్‌మెంట్స్: 'service apartments',
  రిసార్ట్స్: 'resorts',
  సినిమాలు: 'movies cinema',
  థియేటర్లు: 'theatres cinema',
  స్క్రీన్: 'screen cinema',
  బ్లాక్‌బస్టర్స్: 'blockbuster movies',
  శుభ్రపరచడం: 'cleaning',
  పెయింటింగ్: 'painting',
  ప్లంబింగ్: 'plumbing',
};

/** Telugu question filler words carry no retrieval signal. */
const TELUGU_FILLERS = new Set([
  'గురించి', 'చెప్పండి', 'కావాలి', 'కావాల', 'ఏమిటి', 'దయచేసి', 'మీరు',
  'కోసం', 'ఒక', 'మరియు', 'అన్ని', 'దగ్గర', 'ఉన్న', 'ఇవ్వండి', 'చూపించండి',
]);

const CATALOGUE_TELUGU_TERMS: Record<string, string> = Object.fromEntries(
  [classCategories, hotelStayCategories, moviesCategories, pg29Categories, servicesCategories, venue12Categories]
    .flatMap((categories) => categories.flatMap((category) => [
      [category.nameTe, category.name],
      ...category.subcategories.map((subcategory) => [subcategory.te, subcategory.en]),
    ]))
    .filter(([telugu, english]) => typeof telugu === 'string' && typeof english === 'string' && telugu.trim() && english.trim()),
);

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
  ticket: ['movie', 'show'],
  tickets: ['movie', 'show'],
  halls: ['hall', 'venue'],
  hotels: ['hotel', 'stay'],
  classes: ['class', 'course'],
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
  if (/[\u0C00-\u0C7F]/.test(text)) {
    text = text.split(/\s+/).filter((token) => !TELUGU_FILLERS.has(token)).join(' ').trim() || original;
  }

  for (const [telugu, english] of Object.entries(TELUGU_TERMS)) {
    if (text.includes(telugu)) {
      expansions.add(english);
      text = text.split(telugu).join(` ${english} `);
    }
  }

  for (const [telugu, english] of Object.entries(CATALOGUE_TELUGU_TERMS)) {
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

/** Prefer exact authoritative catalogue expansions when semantic search returns
 * nearby services from the same section. Never invents or broadens evidence. */
export function preferExactExpansionMatches(candidates: RagListing[], expansionTerms: string[]): RagListing[] {
  const strongTerms = expansionTerms
    .map((term) => term.trim().toLowerCase())
    .filter((term) => term.length >= 7 && term.split(/\s+/).length >= 2);
  if (strongTerms.length === 0) return candidates;
  const matches = candidates.filter((candidate) => {
    const corpus = [candidate.title, candidate.titleTe, candidate.subcategory, candidate.description, candidate.descriptionTe]
      .filter(Boolean).join(' ').toLowerCase();
    return strongTerms.some((term) => corpus.includes(term));
  });
  return matches.length > 0 ? matches : candidates;
}

/** Metadata/status gate applied after retrieval, before agents see the data. */
export function filterEligibleCandidates(candidates: RagListing[]): RagListing[] {
  return candidates.filter((candidate) => candidate.published !== false && candidate.id.length > 0);
}


const LOCATION_OR_GENERIC = new Set([
  'hyderabad', 'vijayawada', 'visakhapatnam', 'tirupati', 'bengaluru', 'bangalore', 'goa',
  'near', 'nearby', 'city', 'area', 'location', 'in', 'at', 'the', 'best', 'cheap',
  'budget', 'under', 'below', 'for', 'with', 'and', 'good', 'nice', 'something',
  'anything', 'suggest', 'find', 'show', 'need', 'looking', 'top', 'premium', 'please',
  // Generic catalogue section words are not evidence that an unrelated query
  // was answered (e.g. "private jet rental" vs the rental section).
  'rental', 'rentals', 'service', 'services', 'school', 'schools', 'event', 'events',
  'class', 'classes', 'stay', 'stays', 'movie', 'movies', 'venue', 'venues',
  'hotel', 'hotels', 'room', 'rooms', 'listing', 'listings', 'space', 'spaces',
  'private', 'verified', 'professional', 'expert', 'specialist', 'luxury', 'premium',
]);

/**
 * Evidence sufficiency: retrieval must be supported by meaningful query terms
 * (including Telugu expansion terms) or by a high-confidence semantic score.
 * City names and generic intent words alone are not evidence that an unrelated
 * query was answered.
 */
export function hasEvidenceSupport(
  query: string,
  candidates: RagListing[],
  expansionTerms: string[] = [],
): boolean {
  if (candidates.length === 0) return false;
  const corpus = candidates.slice(0, 5).map((candidate) => [
    candidate.title, candidate.sectionType, candidate.categoryId, candidate.subcategory,
    candidate.city, candidate.area, candidate.description,
    ...(candidate.tags ?? []), ...(candidate.highlights ?? []),
  ].filter(Boolean).join(' ').toLowerCase()).join(' ');

  const tokens = new Set<string>();
  for (const word of [query, ...expansionTerms].join(' ').toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if (word.length < 4 || /^\d+$/.test(word) || LOCATION_OR_GENERIC.has(word)) continue;
    tokens.add(word);
  }
  if (tokens.size === 0) return topRelevance(candidates) >= 0.62;
  for (const token of tokens) {
    if (corpus.includes(token)) return true;
    if (token.length >= 6 && corpus.includes(token.slice(0, Math.max(4, token.length - 2)))) return true;
  }
  return topRelevance(candidates) >= 0.62;
}
