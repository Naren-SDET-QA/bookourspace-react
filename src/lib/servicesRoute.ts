import { parseMarketHash } from './marketplaceRoute';

export const SERVICES_CATEGORY_IDS = [
  'cleaning',
  'painting',
  'movers',
  'renovation',
  'makeup',
  'mosquito',
  'village',
  'milk',
  'appliances',
  'handyman',
] as const;

export type ServicesCategoryId = (typeof SERVICES_CATEGORY_IDS)[number];

const CATEGORY_SET = new Set<string>(SERVICES_CATEGORY_IDS);

export type ServicesPage = 'home' | 'categories' | 'item' | 'provider' | 'orders' | 'helper';

export interface ServicesRoute {
  page: ServicesPage;
  category: ServicesCategoryId | null;
  itemSlug: string | null;
  providerId: string | null;
}

export function isServicesCategoryId(value: string): value is ServicesCategoryId {
  return CATEGORY_SET.has(String(value || '').toLowerCase());
}

const MARKETPLACE_TO_TRIANGLE: Record<string, ServicesCategoryId> = {
  'cat-1': 'cleaning',
  'cat-2': 'handyman',
  'cat-3': 'handyman',
  'cat-4': 'appliances',
  'cat-5': 'renovation',
  'cat-6': 'painting',
  'srv-electrician': 'handyman',
  'srv-salon': 'makeup',
  'srv-packers': 'movers',
  'srv-pest': 'cleaning',
  'srv-cctv': 'handyman',
};

/** Map a hub / listing category id onto a Style 2 Services category page. */
export function triangleCategoryFromMarketplaceId(id: string): ServicesCategoryId | null {
  const raw = String(id || '').trim().toLowerCase();
  if (!raw || raw === 'all') return null;
  if (isServicesCategoryId(raw)) return raw;
  return MARKETPLACE_TO_TRIANGLE[raw] ?? null;
}

export function slugifyServiceItem(name: string): string {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function findItemNameForSlug(
  groups: Record<string, Array<{ items: string[] }>>,
  category: string,
  slug: string,
): string | null {
  const want = slugifyServiceItem(slug);
  if (!want) return null;
  for (const group of groups[category] ?? []) {
    for (const item of group.items) {
      if (slugifyServiceItem(item) === want) return item;
    }
  }
  return null;
}

function emptyRoute(page: ServicesPage, category: ServicesCategoryId | null = null): ServicesRoute {
  return { page, category, itemSlug: null, providerId: null };
}

/**
 * Parse `#services`, `#services/cleaning`, `#services/cleaning/bathroom-cleaning`,
 * `#services/orders`, and `#services/human-help`. Retired style segments are
 * stripped by canonicalizeServicesHash before this runs.
 */
export function parseServicesRoute(rawHash: string): ServicesRoute | null {
  const { head, rest } = parseMarketHash(rawHash);
  if (head !== 'services') return null;
  const parts = rest.split('/').filter(Boolean);
  const first = parts[0] || '';
  if (!first) return emptyRoute('home');
  if (first === 'orders') return emptyRoute('orders');
  if (first === 'human-help' || first === 'helper' || first === 'need-helper') {
    return emptyRoute('helper');
  }
  if (first === 'more' || first === 'categories') {
    const category = isServicesCategoryId(parts[1]) ? parts[1] : 'cleaning';
    return emptyRoute('categories', category);
  }
  if (!isServicesCategoryId(first)) return emptyRoute('home');
  const itemSlug = parts[1] || null;
  let providerId: string | null = null;
  if (parts[2]) {
    try {
      providerId = decodeURIComponent(parts[2]);
    } catch {
      providerId = parts[2];
    }
  }
  if (providerId && itemSlug) return { page: 'provider', category: first, itemSlug, providerId };
  if (itemSlug) return { page: 'item', category: first, itemSlug, providerId: null };
  return emptyRoute('categories', first);
}

/** Hash body (no leading #) that stays inside Services. */
export function hashForServicesRoute(route: Pick<ServicesRoute, 'page' | 'category' | 'itemSlug' | 'providerId'>): string {
  if (route.page === 'home') return 'services';
  if (route.page === 'orders') return 'services/orders';
  if (route.page === 'helper') return 'services/human-help';
  const category = route.category && isServicesCategoryId(route.category) ? route.category : 'cleaning';
  const item = route.itemSlug ? slugifyServiceItem(route.itemSlug) : '';
  if ((route.page === 'item' || route.page === 'provider') && item) {
    if (route.page === 'provider' && route.providerId) {
      return `services/${category}/${item}/${encodeURIComponent(route.providerId)}`;
    }
    return `services/${category}/${item}`;
  }
  return `services/${category}`;
}
