#!/usr/bin/env node
/**
 * BookOurSpace development-only foundational bootstrap.
 *
 * This is intentionally separate from Supabase's numbered migration history.
 * It loads the cumulative legacy baseline, then normalizes public.is_admin to
 * the production-verified contract before numbered migrations are pushed.
 * It refuses hosted/non-loopback targets and never runs numbered migrations.
 *
 * Usage:
 *   node scripts/dev-bootstrap.mjs --db-url postgresql://postgres@127.0.0.1:58432/postgres
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourcePath = path.join(root, 'supabase', 'schema_and_rls.sql');
const sourceSha256 = 'f37bdbcaf1870a05fe8f45acbf2ec17f0cc99162cd7e60270d5f8d5fabe412c2';
const canonicalIsAdmin = `
begin;
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles profile
    where profile.id = (select auth.uid())
      and profile.role = 'admin'
      and profile.account_status = 'active'
  );
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;
comment on function public.is_admin() is
  'True only for an authenticated profile with role=admin and account_status=active.';
commit;`;

function value(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : null;
}

const dbUrl = value('--db-url');
if (!dbUrl || process.argv.includes('--help')) {
  console.error('usage: node scripts/dev-bootstrap.mjs --db-url postgresql://...@127.0.0.1:<port>/postgres');
  process.exit(2);
}

let parsed;
try { parsed = new URL(dbUrl); } catch { console.error('BLOCKED: invalid database URL'); process.exit(2); }
if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
  console.error('BLOCKED: only PostgreSQL URLs are accepted'); process.exit(2);
}
if (!['127.0.0.1', 'localhost', '::1'].includes(parsed.hostname)) {
  console.error('BLOCKED: development bootstrap accepts loopback targets only'); process.exit(3);
}

const source = readFileSync(sourcePath);
const actualSha256 = createHash('sha256').update(source).digest('hex');
if (actualSha256 !== sourceSha256) {
  console.error(`BLOCKED: baseline checksum mismatch (expected ${sourceSha256}, got ${actualSha256})`);
  process.exit(3);
}

const psql = (args, input) => execFileSync('psql', ['--no-psqlrc', '--quiet', '--set', 'ON_ERROR_STOP=1', ...args], {
  cwd: root,
  env: { ...process.env, PGDATABASE: undefined, PGPASSWORD: undefined },
  input,
  stdio: ['pipe', 'inherit', 'inherit'],
});

console.log(`DEVELOPMENT ONLY: applying baseline ${sourceSha256}`);
psql(['--dbname', dbUrl, '--file', sourcePath]);
console.log('DEVELOPMENT ONLY: normalizing canonical public.is_admin()');
psql(['--dbname', dbUrl], canonicalIsAdmin);
console.log('BOOTSTRAP VERIFIED: baseline loaded; numbered migrations were not executed');
