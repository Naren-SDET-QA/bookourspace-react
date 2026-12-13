/**
 * Restore the pre-OAuth marketplace destination after a Google redirect.
 *
 * The values come from `sessionStorage`, which is attacker-controlled if a
 * script can run in the page. Only an in-app hash (never a full URL, scheme or
 * protocol-relative path) is accepted, so the restoration cannot become an open
 * redirect. The section is mapped through a fixed allowlist to the same hashes
 * the router understands.
 */

const SECTION_HASH: Readonly<Record<string, string>> = Object.freeze({
  pg_hostels: '#pg',
  classes: '#classes',
  services: '#services',
  venues: '#venues',
  hotel_stay: '#stays',
  movies: '#movies',
});

const SAFE_HASH = /^#[a-z0-9][a-z0-9/_-]{0,120}$/i;

export function resolveOAuthReturnHash(returnHash: unknown, returnSection: unknown): string {
  const rawHash = typeof returnHash === 'string' ? returnHash.trim() : '';
  if (SAFE_HASH.test(rawHash)) return rawHash;
  const section = typeof returnSection === 'string' ? returnSection.trim() : '';
  return SECTION_HASH[section] || '';
}
