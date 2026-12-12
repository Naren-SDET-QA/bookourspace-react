/**
 * Web API origin routing.
 *
 * The SPA calls same-origin `/api/*` endpoints that are implemented by the
 * Express server in `server.ts`. That works when the Node process serves the
 * built assets. On a static-only host (for example Hostinger shared static
 * hosting) nothing executes `/api/*`, so those requests 404.
 *
 * `VITE_WEB_API_ORIGIN` lets the same build target a Node-capable API host
 * without touching the 80+ call sites: requests to `/api/*` are rewritten to
 * that origin, while every other request stays untouched. The API host must be
 * one of the repository's supported Node runtimes; this module never makes a
 * static host execute backend code.
 *
 * Safety rules, all fail-closed:
 *   - the origin must be absolute HTTP(S), origin-only (no path, query,
 *     credentials, hash, or trailing slash);
 *   - it must never be a Supabase host (the API backend is not Supabase);
 *   - production builds require HTTPS (localhost is allowed for development);
 *   - only same-origin `/api` and `/api/*` requests are rewritten, so
 *     third-party and asset requests can never be redirected.
 */
export interface WebApiEnvironment {
  VITE_WEB_API_ORIGIN?: string;
  PROD?: boolean;
  DEV?: boolean;
}

export const WEB_API_ORIGIN_VAR = 'VITE_WEB_API_ORIGIN';

function isLocalhost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname === '::1';
}

/**
 * Validates a configured web API origin. Returns '' when unset. Throws on a
 * malformed or unsafe value so a misconfigured production build fails loudly
 * instead of silently calling the wrong host.
 */
export function resolveWebApiOrigin(env: WebApiEnvironment): string {
  const raw = typeof env.VITE_WEB_API_ORIGIN === 'string' ? env.VITE_WEB_API_ORIGIN.trim() : '';
  if (!raw) return '';

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new TypeError(`${WEB_API_ORIGIN_VAR} must be an absolute HTTP(S) origin.`);
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new TypeError(`${WEB_API_ORIGIN_VAR} must use http or https.`);
  }
  if (parsed.username || parsed.password) {
    throw new TypeError(`${WEB_API_ORIGIN_VAR} must not contain credentials.`);
  }
  if (parsed.pathname !== '/' || parsed.search || parsed.hash) {
    throw new TypeError(`${WEB_API_ORIGIN_VAR} must be an origin only (no path, query, or hash).`);
  }
  if (/(^|\.)supabase\.(co|in)$/i.test(parsed.hostname)) {
    throw new TypeError(`${WEB_API_ORIGIN_VAR} must be the BookOurSpace API origin, not Supabase.`);
  }
  if (env.PROD === true && parsed.protocol !== 'https:' && !isLocalhost(parsed.hostname)) {
    throw new TypeError(`${WEB_API_ORIGIN_VAR} must be HTTPS in a production build.`);
  }

  return parsed.origin;
}

/** True for same-origin `/api` or `/api/*` requests. */
export function isWebApiRequest(input: RequestInfo | URL, currentOrigin: string): boolean {
  try {
    const url = input instanceof URL ? input : new URL(typeof input === 'string' ? input : input.url, currentOrigin);
    return url.origin === currentOrigin
      && (url.pathname === '/api' || url.pathname.startsWith('/api/'));
  } catch {
    return false;
  }
}

export interface WebApiRoutingOptions {
  origin: string;
  currentOrigin: string;
}

/**
 * Rewrites a same-origin `/api/*` request to the configured API origin.
 * Returns the original input untouched when the origin is unset or the request
 * is not a same-origin API call.
 */
export function routeWebApiRequest(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  options: WebApiRoutingOptions,
): [RequestInfo | URL, RequestInit | undefined] {
  if (!options.origin || !isWebApiRequest(input, options.currentOrigin)) {
    return [input, init];
  }

  const original = input instanceof URL
    ? input
    : new URL(typeof input === 'string' ? input : input.url, options.currentOrigin);
  const target = new URL(original.pathname + original.search, options.origin);

  if (input instanceof Request) {
    return [new Request(target.toString(), input), init];
  }
  return [target.toString(), init];
}

/**
 * Installs the routing shim once for browser builds. It is a no-op when
 * `VITE_WEB_API_ORIGIN` is unset, so same-origin deployments keep working.
 */
export function installWebApiTransport(): void {
  if (typeof window === 'undefined') return;

  const target = window as Window & { __bosWebApiTransportInstalled?: boolean };
  if (target.__bosWebApiTransportInstalled) return;

  let origin: string;
  try {
    // Pass an explicit object: handing Vite the whole `import.meta.env` would
    // inline every build-time variable into the browser bundle.
    origin = resolveWebApiOrigin({
      VITE_WEB_API_ORIGIN: import.meta.env?.VITE_WEB_API_ORIGIN,
      PROD: import.meta.env?.PROD,
      DEV: import.meta.env?.DEV,
    });
  } catch (error) {
    // A misconfigured production build must not boot into silent same-origin
    // API failures against a static host.
    throw error;
  }
  if (!origin) return;

  const originalFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const [routedInput, routedInit] = routeWebApiRequest(input, init, {
      origin,
      currentOrigin: window.location.origin,
    });
    return originalFetch(routedInput, routedInit);
  };
  target.__bosWebApiTransportInstalled = true;
}
