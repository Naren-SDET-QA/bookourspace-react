/**
 * Extra Host headers Vite 8 may accept besides its built-in localhost and IP
 * allowlist. Used for a Cloudflare Quick Tunnel hostname (or another preview
 * host) without turning the check off.
 *
 * Vite already allows IPv4/IPv6 and localhost. Do not set `allowedHosts: true`
 * or a suffix wildcard such as `.trycloudflare.com` — that would accept any
 * matching Host header (DNS rebinding). Only exact hostnames from
 * BOS_VITE_ALLOWED_HOSTS are added.
 */
const FQDN_RE =
  /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

const REJECTED_TOKENS = new Set(['true', 'false', '*', 'all', 'any']);

export function resolveViteAllowedHosts(
  env: Record<string, string | undefined> = process.env,
): string[] {
  const raw = String(env.BOS_VITE_ALLOWED_HOSTS ?? '').trim();
  if (!raw) return [];

  const hosts: string[] = [];
  for (const part of raw.split(',')) {
    let value = part.trim().toLowerCase();
    if (!value) continue;
    if (REJECTED_TOKENS.has(value)) continue;
    // Suffix wildcards (" .trycloudflare.com ") are a host-header bypass.
    if (value.startsWith('.')) continue;
    if (value.includes('/') || value.includes(' ') || value.includes(':')) continue;
    if (!FQDN_RE.test(value)) continue;
    if (!hosts.includes(value)) hosts.push(value);
  }
  return hosts;
}
