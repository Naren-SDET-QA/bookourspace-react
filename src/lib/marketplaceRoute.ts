import type { MarketSectionType } from '../data/moduleCategories';

/** Canonical hash body (no leading #) for each marketplace module. */
export const MARKET_SECTION_TO_HASH: Record<MarketSectionType, string> = {
  pg_hostels: 'pg',
  classes: 'classes',
  venues: 'venues',
  services: 'services',
  hotel_stay: 'stays',
  movies: 'movies',
};

const HASH_TO_SECTION: Record<string, MarketSectionType> = {
  pg: 'pg_hostels',
  classes: 'classes',
  venues: 'venues',
  halls: 'venues',
  services: 'services',
  stays: 'hotel_stay',
  hotels: 'hotel_stay',
  movies: 'movies',
  cinema: 'movies',
};

export interface ParsedMarketHash {
  head: string;
  rest: string;
  section: MarketSectionType | null;
}

export function parseMarketHash(rawHash: string): ParsedMarketHash {
  const hash = String(rawHash || '').replace(/^#/, '').toLowerCase();
  const [head = '', ...restParts] = hash.split('/');
  return {
    head,
    rest: restParts.join('/'),
    section: HASH_TO_SECTION[head] ?? null,
  };
}

/**
 * True when the hash is the module landing page (not a nested detail/style
 * segment). `#pg/search` is treated as the PG landing page.
 */
export function isModuleRootHash(rawHash: string): boolean {
  const { head, rest, section } = parseMarketHash(rawHash);
  if (!head) return true;
  if (!section) return false;
  return !rest || rest === 'search';
}

/**
 * Parent module hash body for a nested route. Listing ids cannot be mapped
 * without the listing record; those return ''.
 * `#pg/pg/<id>` and `#pg/style3` both return `pg` — never `movies`.
 */
export function parentModuleHash(rawHash: string): string {
  const { head, section } = parseMarketHash(rawHash);
  if (head.startsWith('venue-')) return MARKET_SECTION_TO_HASH.venues;
  if (head.startsWith('listing-') || head.startsWith('listing/')) return '';
  if (!section) return '';
  return MARKET_SECTION_TO_HASH[section];
}

export function hashForMarketSection(section: MarketSectionType): string {
  return MARKET_SECTION_TO_HASH[section];
}

const RETIRED_SERVICES_STYLES = new Set([
  'old',
  '1',
  'services1',
  'triangle',
  '2',
  'services2',
  'noddyy',
  '3',
  'services3',
  'style1',
  'style2',
  'style3',
]);

/**
 * Services is locked to Style 2. Retired style segments rewrite to `#services`
 * so a bookmark cannot reopen Style 1 or Style 3.
 */
export function canonicalizeServicesHash(rawHash: string): string {
  const hash = String(rawHash || '').replace(/^#/, '');
  const [head = '', style = '', ...rest] = hash.split('/');
  if (head.toLowerCase() !== 'services') return hash;
  if (!style || RETIRED_SERVICES_STYLES.has(style.toLowerCase())) {
    return rest.length ? `services/${rest.join('/')}` : 'services';
  }
  return hash;
}

const PG_RESERVED_SEGMENTS = new Set([
  'search',
  'style1',
  'style2',
  'style3',
  'style4',
  'style5',
  'cards',
  '1',
  '2',
  '3',
  '4',
  '5',
  'old',
]);

/** Canonical deep link for a PG listing inside the Style 3 section (`#pg/pg/<id>`). */
export function hashForPgListing(listingId: string): string {
  return `pg/pg/${encodeURIComponent(String(listingId || '').trim())}`;
}

/**
 * Listing id from `#pg/pg/<id>` or `#pg/<id>`. Style/search segments are ignored
 * so a reserved hash never opens as a listing.
 */
export function pgListingIdFromHash(rawHash: string): string | null {
  const raw = String(rawHash || '').replace(/^#/, '');
  const [head, ...restParts] = raw.split('/');
  if (head.toLowerCase() !== 'pg' || restParts.length === 0) return null;
  if (restParts[0].toLowerCase() === 'pg' && restParts[1]) {
    try {
      return decodeURIComponent(restParts.slice(1).join('/'));
    } catch {
      return restParts.slice(1).join('/');
    }
  }
  if (restParts.length === 1 && !PG_RESERVED_SEGMENTS.has(restParts[0].toLowerCase())) {
    try {
      return decodeURIComponent(restParts[0]);
    } catch {
      return restParts[0];
    }
  }
  return null;
}

/**
 * Write the location hash without wiping history.state (location-picker and
 * other overlay markers live there). `pushState`/`replaceState` do not fire
 * `hashchange`; this helper dispatches one so the shell router stays in sync.
 */
export function pinSectionRoute(
  hashBody: string,
  mode: 'push' | 'replace' = 'replace',
): void {
  if (typeof window === 'undefined') return;
  const nextHash = hashBody ? `#${String(hashBody).replace(/^#/, '')}` : '';
  const url = `${window.location.pathname}${window.location.search}${nextHash}`;
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (url === current) return;
  const state = window.history.state;
  if (mode === 'push') window.history.pushState(state, '', url);
  else window.history.replaceState(state, '', url);
  try {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } catch {
    window.dispatchEvent(new Event('hashchange'));
  }
}
