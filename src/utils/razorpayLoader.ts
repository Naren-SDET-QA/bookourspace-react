/**
 * Utility to load and manage Razorpay Checkout SDK (checkout.js)
 */

declare global {
  interface Window {
    Razorpay?: any;
  }
}

export function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      return resolve(false);
    }

    if (window.Razorpay) {
      return resolve(true);
    }

    let resolved = false;
    const finish = (result: boolean) => {
      if (!resolved) {
        resolved = true;
        resolve(result);
      }
    };

    // Max 1500ms timeout so the UI never hangs even if Razorpay CDN is blocked
    const timer = setTimeout(() => {
      finish(Boolean(window.Razorpay));
    }, 1500);

    // Fast interval check for script readiness
    const interval = setInterval(() => {
      if (typeof window !== 'undefined' && window.Razorpay) {
        clearInterval(interval);
        clearTimeout(timer);
        finish(true);
      }
    }, 80);

    const existingScript = document.querySelector('script[src*="checkout.razorpay.com"]');
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => {
        clearInterval(interval);
        clearTimeout(timer);
        finish(Boolean(window.Razorpay));
      };
      script.onerror = () => {
        clearInterval(interval);
        clearTimeout(timer);
        finish(false);
      };
      document.body.appendChild(script);
    }
  });
}

const RAZORPAY_OVERLAY_SELECTORS = [
  '.razorpay-container',
  '.razorpay-backdrop',
  '.razorpay-checkout-frame',
  '#razorpay-embed-frame',
  'iframe[src*="checkout.razorpay.com"]',
  'iframe[src*="api.razorpay.com"]',
];

const RAZORPAY_CHECKOUT_OPEN_ATTR = 'bosRazorpayCheckout';
let overlayDismissTimers: number[] = [];

function razorpayCheckoutIsOpen(): boolean {
  return typeof document !== 'undefined' && document.body.dataset[RAZORPAY_CHECKOUT_OPEN_ATTR] === 'open';
}

/** Call immediately before Razorpay.open() so leftover-dismiss cannot tear down Checkout. */
export function beginRazorpayCheckoutOverlay(): void {
  cancelScheduledRazorpayOverlayDismiss();
  if (typeof document === 'undefined') return;
  document.body.dataset[RAZORPAY_CHECKOUT_OPEN_ATTR] = 'open';
}

export function endRazorpayCheckoutOverlay(): void {
  if (typeof document === 'undefined') return;
  delete document.body.dataset[RAZORPAY_CHECKOUT_OPEN_ATTR];
}

export function cancelScheduledRazorpayOverlayDismiss(): void {
  if (typeof window === 'undefined') return;
  for (const id of overlayDismissTimers) window.clearTimeout(id);
  overlayDismissTimers = [];
}

/**
 * Razorpay Checkout can leave a full-screen iframe after the guest taps Cancel.
 * That overlay sits above hotel Back / Home Hub and swallows clicks.
 */
export function dismissRazorpayCheckoutOverlay(): void {
  if (typeof document === 'undefined') return;
  if (razorpayCheckoutIsOpen()) return;
  for (const selector of RAZORPAY_OVERLAY_SELECTORS) {
    document.querySelectorAll(selector).forEach((node) => {
      const parent = node.parentElement;
      const parentLooksLikeCheckout = Boolean(
        parent
        && parent !== document.body
        && parent !== document.documentElement
        && /razorpay/i.test(`${parent.id} ${parent.className}`),
      );
      if (node.tagName === 'IFRAME' && parentLooksLikeCheckout && parent) parent.remove();
      else node.remove();
    });
  }
  document.body.style.removeProperty('overflow');
  document.documentElement.style.removeProperty('overflow');
  document.body.classList.remove('razorpay-backdrop');
}

/** Razorpay sometimes re-inserts the iframe one frame after Cancel. */
export function scheduleDismissRazorpayCheckoutOverlay(): void {
  if (razorpayCheckoutIsOpen()) return;
  dismissRazorpayCheckoutOverlay();
  if (typeof window === 'undefined') return;
  window.requestAnimationFrame(() => {
    if (!razorpayCheckoutIsOpen()) dismissRazorpayCheckoutOverlay();
  });
  overlayDismissTimers.push(window.setTimeout(() => {
    if (!razorpayCheckoutIsOpen()) dismissRazorpayCheckoutOverlay();
  }, 350));
}

/**
 * After Cancel, a leftover overlay can sit above hotel Back. The first
 * pointerdown removes it and forwards the click to the control underneath.
 * Live Checkout is left alone so Pay / Cancel still reach Razorpay.
 */
export function installRazorpayLeftoverClickThrough(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
  const onPointerDown = (event: PointerEvent) => {
    if (razorpayCheckoutIsOpen()) return;
    const target = event.target;
    if (!(target instanceof Node)) return;
    const overlayHit = RAZORPAY_OVERLAY_SELECTORS.some((selector) => (
      Array.from(document.querySelectorAll(selector)).some((node) => node === target || node.contains(target))
    ));
    if (!overlayHit) return;
    dismissRazorpayCheckoutOverlay();
    const next = document.elementFromPoint(event.clientX, event.clientY);
    if (!(next instanceof HTMLElement) || next === target) return;
    event.preventDefault();
    event.stopPropagation();
    next.click();
  };
  window.addEventListener('pointerdown', onPointerDown, true);
  return () => window.removeEventListener('pointerdown', onPointerDown, true);
}

export const STAY_CHROME_BACK_EVENT = 'bos-stay-chrome-back';

export function requestStayChromeBack(): boolean {
  if (typeof window === 'undefined') return false;
  endRazorpayCheckoutOverlay();
  dismissRazorpayCheckoutOverlay();
  const event = new CustomEvent(STAY_CHROME_BACK_EVENT, { cancelable: true });
  return !window.dispatchEvent(event);
}
