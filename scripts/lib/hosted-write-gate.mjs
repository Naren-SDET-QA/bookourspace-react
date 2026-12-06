/**
 * Hosted-write approval gate for local verification scripts.
 *
 * A script that creates Auth rows, table rows or Storage objects in a hosted
 * Supabase project must (1) prove which project it addresses and (2) see the
 * owner's approval for that exact project reference. The approval is read from
 * the process environment only, never from `.env` / `.env.local`, so a loaded
 * dotfile cannot silently authorize a write.
 *
 * This mirrors the existing shell harnesses, which require
 * BOS_HOSTED_WRITE_APPROVED=<project-ref> before they open a connection.
 * Nothing here connects to anything; callers exit before constructing a client
 * when the gate refuses.
 */

const PROJECT_HOST = /^(?:db\.)?([a-z0-9]{20})\.supabase\.(?:co|in)$/;
const POOLER_HOST = /\.pooler\.supabase\.com$/;
const POOLER_USER = /^postgres\.([a-z0-9]{20})$/;

/** Project ref named by the API URL (https://<ref>.supabase.co or .in). */
export function projectRefFromApiUrl(raw) {
  try {
    const match = PROJECT_HOST.exec(new URL(raw).hostname.toLowerCase());
    return match ? match[1] : '';
  } catch {
    return '';
  }
}

/** Project ref named by a direct (db.<ref>.supabase.co) or pooler database URL. */
export function projectRefFromDatabaseUrl(raw) {
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return '';
  }
  const host = parsed.hostname.toLowerCase();
  const direct = PROJECT_HOST.exec(host);
  if (direct) return direct[1];
  if (!POOLER_HOST.test(host)) return '';
  let user = '';
  try {
    user = decodeURIComponent(parsed.username || '');
  } catch {
    return '';
  }
  const pooled = POOLER_USER.exec(user);
  return pooled ? pooled[1] : '';
}

/**
 * Returns { ok, reason, ref, message }. Refuses when the two URLs do not name
 * the same project, or when the approval does not equal that project ref.
 */
export function checkHostedWriteGate({ supabaseUrl, databaseUrl, approved }) {
  const apiRef = projectRefFromApiUrl(supabaseUrl);
  const databaseRef = projectRefFromDatabaseUrl(databaseUrl);
  if (!apiRef || !databaseRef || apiRef !== databaseRef) {
    return {
      ok: false,
      reason: 'unpinned-target',
      ref: '',
      message:
        `BLOCKED: the API URL and the database URL must both name the same Supabase project ` +
        `(api: ${apiRef || 'unresolved'}, database: ${databaseRef || 'unresolved'}). ` +
        'No connection was attempted.',
    };
  }
  const approval = String(approved ?? '').trim();
  if (approval !== apiRef) {
    return {
      ok: false,
      reason: 'missing-approval',
      ref: apiRef,
      message:
        `BLOCKED: hosted writes to ${apiRef} require BOS_HOSTED_WRITE_APPROVED=${apiRef} ` +
        'exported by the owner for this run. No connection was attempted.',
    };
  }
  return { ok: true, reason: 'approved', ref: apiRef, message: `hosted project ${apiRef} approved for this run` };
}
