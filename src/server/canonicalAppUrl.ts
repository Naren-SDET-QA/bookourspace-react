/**
 * Canonical production origin validation.
 *
 * `APP_URL` is used for OAuth callbacks, contact links and HTTPS redirects. A
 * value with a path, query, fragment, embedded credentials or a non-default
 * port is not a canonical origin and must never be treated as the production
 * base. Production refuses to start with a non-canonical value; the HTTPS
 * redirect middleware refuses to build a redirect from one.
 */
export function parseCanonicalHttpsOrigin(value: string | undefined | null): string | null {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;
  if (url.search || url.hash) return null;
  if (url.port) return null; // default 443 only; URL normalises explicit :443 to ''
  if (url.pathname !== '/') return null;
  if (!url.hostname) return null;
  return url.origin;
}
