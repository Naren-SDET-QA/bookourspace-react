import { STAY_CHECKOUT_DRAFT_KEY } from './stayCheckoutDraft';
import { STAY_FILTER_STORAGE_KEY } from './stayFilters';
import { dismissRazorpayCheckoutOverlay, endRazorpayCheckoutOverlay } from '../utils/razorpayLoader';

export const STAY_BOOKING_RESULT_KEY = 'bos_stay_booking_result_v1';

export const MARKETPLACE_TRANSIENT_SESSION_KEYS = [
  STAY_CHECKOUT_DRAFT_KEY,
  STAY_BOOKING_RESULT_KEY,
  STAY_FILTER_STORAGE_KEY,
  'bos_oauth_return_section_v1',
  'bos_oauth_return_hash_v1',
  'bos_oauth_return_path_v1',
] as const;

export const RELOAD_HUB_FLAG = '__bosMarketplaceReloadHub';

type MarketplaceWindow = Window & {
  [RELOAD_HUB_FLAG]?: boolean;
};

function marketplaceWindow(): MarketplaceWindow | null {
  try {
    const w = (globalThis as { window?: MarketplaceWindow }).window;
    return w ?? null;
  } catch {
    return null;
  }
}

export function isProtectedMarketplaceHash(rawHash: string): boolean {
  const hash = String(rawHash || '').replace(/^#/, '').toLowerCase();
  return hash === 'login'
    || hash === 'admin'
    || hash.startsWith('admin/')
    || hash === 'provider'
    || hash.startsWith('provider/');
}

export function isDocumentReload(win?: MarketplaceWindow | null): boolean {
  const target = win === undefined ? marketplaceWindow() : win;
  const perf = (target as { performance?: Performance & { navigation?: { type?: number } } } | null)?.performance
    ?? (typeof performance === 'undefined' ? undefined : performance as Performance & { navigation?: { type?: number } });
  if (!perf) return false;
  try {
    const entries = perf.getEntriesByType('navigation') as Array<{ type?: string }>;
    if (entries[0]?.type === 'reload') return true;
    return perf.navigation?.type === 1;
  } catch {
    return false;
  }
}

export function clearTransientMarketplaceSession(storage?: Pick<Storage, 'removeItem'> | null): void {
  let store = storage;
  if (store === undefined) {
    try {
      store = marketplaceWindow()?.sessionStorage ?? null;
    } catch {
      store = null;
    }
  }
  if (!store) return;
  for (const key of MARKETPLACE_TRANSIENT_SESSION_KEYS) {
    try { store.removeItem(key); } catch { /* private mode */ }
  }
}

export function marketplaceHubHref(win?: MarketplaceWindow | null): string {
  const target = win === undefined ? marketplaceWindow() : win;
  if (!target) return '/';
  return target.location.pathname || '/';
}

export function resetMarketplaceToHubLocation(win?: MarketplaceWindow | null): boolean {
  const target = win === undefined ? marketplaceWindow() : win;
  if (!target) return false;
  const next = marketplaceHubHref(target);
  const current = `${target.location.pathname}${target.location.search}${target.location.hash}`;
  if (current === next) return false;
  target.history.replaceState(target.history.state, '', next);
  return true;
}

export function clearLiveMarketplaceOverlays(): void {
  endRazorpayCheckoutOverlay();
  dismissRazorpayCheckoutOverlay();
}

/**
 * Hard refresh of a customer marketplace URL returns the hub. Admin, provider,
 * and login hashes stay so those consoles remain reachable.
 */
export function consumeReloadToMarketplaceHub(win?: MarketplaceWindow | null): boolean {
  const target = win === undefined ? marketplaceWindow() : win;
  if (!target) return false;
  if (target[RELOAD_HUB_FLAG]) return true;
  if (!isDocumentReload(target)) return false;
  if (isProtectedMarketplaceHash(target.location.hash)) return false;
  target[RELOAD_HUB_FLAG] = true;
  clearTransientMarketplaceSession(target.sessionStorage);
  clearLiveMarketplaceOverlays();
  resetMarketplaceToHubLocation(target);
  return true;
}
