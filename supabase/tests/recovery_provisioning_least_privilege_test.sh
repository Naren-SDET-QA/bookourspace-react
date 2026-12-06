#!/usr/bin/env bash
# Least-privilege guards for supabase/recovery/production_readonly_role_provisioning.sql.
# Static analysis only: the SQL is never executed against a database.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PROVISIONING="$ROOT/supabase/recovery/production_readonly_role_provisioning.sql"

[ -f "$PROVISIONING" ] || { printf 'FAIL: %s is missing\n' "$PROVISIONING" >&2; exit 1; }

# Code lines only: the file's rationale lives in `--` comments, and a forbidden
# pattern inside a comment is not a grant.
CODE="$(grep -v '^[[:space:]]*--' "$PROVISIONING")"

pass_count=0
fail_count=0

ok() {
  pass_count=$((pass_count + 1))
  printf 'PASS: %s\n' "$1"
}

bad() {
  fail_count=$((fail_count + 1))
  printf 'FAIL: %s\n' "$1" >&2
  printf '      %s\n' "$2" >&2
}

forbid() {
  local label="$1" pattern="$2" hit
  if hit="$(grep -Ein "$pattern" <<<"$CODE")"; then
    bad "$label" "matched: $hit"
  else
    ok "$label"
  fi
}

require() {
  local label="$1" pattern="$2"
  if grep -Eqi "$pattern" <<<"$CODE"; then
    ok "$label"
  else
    bad "$label" "no code line matches /$pattern/"
  fi
}

# --- unsafe grants that must never return ----------------------------------
forbid 'no SELECT on all auth tables' 'grant[[:space:]]+select[[:space:]]+on[[:space:]]+all[[:space:]]+tables[[:space:]]+in[[:space:]]+schema[[:space:]]+auth'
forbid 'no SELECT on all storage tables' 'grant[[:space:]]+select[[:space:]]+on[[:space:]]+all[[:space:]]+tables[[:space:]]+in[[:space:]]+schema[[:space:]]+storage'
forbid 'no SELECT on all auth sequences' 'grant[[:space:]]+select[[:space:]]+on[[:space:]]+all[[:space:]]+sequences[[:space:]]+in[[:space:]]+schema[[:space:]]+auth'
forbid 'no SELECT on all storage sequences' 'grant[[:space:]]+select[[:space:]]+on[[:space:]]+all[[:space:]]+sequences[[:space:]]+in[[:space:]]+schema[[:space:]]+storage'
forbid 'no USAGE on schema auth' 'grant[[:space:]]+usage[[:space:]]+on[[:space:]]+schema[^;]*auth'
forbid 'no USAGE on schema extensions' 'grant[[:space:]]+usage[[:space:]]+on[[:space:]]+schema[^;]*extensions'
forbid 'no default privileges for auth' 'alter[[:space:]]+default[[:space:]]+privileges[[:space:]]+in[[:space:]]+schema[[:space:]]+auth'
forbid 'no default privileges for storage' 'alter[[:space:]]+default[[:space:]]+privileges[[:space:]]+in[[:space:]]+schema[[:space:]]+storage'
forbid 'no grants to PUBLIC' '[[:space:]]to[[:space:]]+public[[:space:]]*;'
forbid 'no BYPASSRLS grant or alter' '(alter[[:space:]]+role|grant)[^;]*bypassrls'
forbid 'no credential in executable SQL' 'password'

# --- the allowlist is explicit ---------------------------------------------
# `alter default privileges ... grant select on tables` is not a table-level
# grant, so it is excluded before the named-object allowlist is applied.
unexpected_tables="$(grep -Ei 'grant[[:space:]]+select[[:space:]]+on[[:space:]]+table' <<<"$CODE" \
  | grep -Eiv 'alter[[:space:]]+default[[:space:]]+privileges' \
  | grep -Ev 'storage\.(buckets|objects)|supabase_migrations\.schema_migrations' || true)"
if [ -z "$unexpected_tables" ]; then
  ok 'table-level SELECT grants are limited to the storage allowlist'
else
  bad 'table-level SELECT grants are limited to the storage allowlist' "$unexpected_tables"
fi

require 'grants SELECT on public tables (approved scope)' 'grant[[:space:]]+select[[:space:]]+on[[:space:]]+all[[:space:]]+tables[[:space:]]+in[[:space:]]+schema[[:space:]]+public'
require 'grants SELECT on public sequences only' 'grant[[:space:]]+select[[:space:]]+on[[:space:]]+all[[:space:]]+sequences[[:space:]]+in[[:space:]]+schema[[:space:]]+public'
require 'grants SELECT on storage.buckets' 'grant[[:space:]]+select[[:space:]]+on[[:space:]]+table[[:space:]]+storage\.buckets'
require 'grants SELECT on storage.objects' 'grant[[:space:]]+select[[:space:]]+on[[:space:]]+table[[:space:]]+storage\.objects'
require 'grants SELECT on migration ledger' 'grant[[:space:]]+select[[:space:]]+on[[:space:]]+table[[:space:]]+supabase_migrations\.schema_migrations'
require 'grants USAGE on migration schema' 'grant[[:space:]]+usage[[:space:]]+on[[:space:]]+schema[[:space:]]+supabase_migrations'

# --- role attributes --------------------------------------------------------
require 'creates bos_recovery_readonly' 'create[[:space:]]+role[[:space:]]+bos_recovery_readonly'
for attribute in login nosuperuser nocreatedb nocreaterole noinherit noreplication nobypassrls; do
  require "role keeps $attribute" "[[:space:]]$attribute([[:space:]]|$)"
done
forbid 'role is never granted SUPERUSER' 'alter[[:space:]]+role[^;]*superuser'

# --- defence in depth and self-check ---------------------------------------
require 'revokes table writes in scope' 'revoke[[:space:]]+insert,[[:space:]]+update,[[:space:]]+delete'
require 'revokes sequence advance in scope' 'revoke[[:space:]]+update,[[:space:]]+usage'
require 'revokes auth schema usage' 'revoke[[:space:]]+usage,[[:space:]]+create[[:space:]]+on[[:space:]]+schema[[:space:]]+auth'
require 'has a POSTCHECK block before commit' 'postcheck_failed'
require 'refuses to re-create an existing role' 'ROLE_ALREADY_EXISTS'

# Ordering: COMMIT must follow the POSTCHECK block.
postcheck_line="$(grep -ni 'postcheck_failed' "$PROVISIONING" | head -1 | cut -d: -f1)"
commit_line="$(grep -niE '^[[:space:]]*commit;' "$PROVISIONING" | head -1 | cut -d: -f1)"
if [ -n "$postcheck_line" ] && [ -n "$commit_line" ] && [ "$postcheck_line" -lt "$commit_line" ]; then
  ok 'POSTCHECK runs before COMMIT'
else
  bad 'POSTCHECK runs before COMMIT' "postcheck_line=${postcheck_line:-none} commit_line=${commit_line:-none}"
fi

if [ "$fail_count" -eq 0 ]; then
  printf 'PASS: %s least-privilege checks passed\n' "$pass_count"
  exit 0
fi
printf 'FAIL: %s of %s least-privilege checks failed\n' "$fail_count" "$((pass_count + fail_count))" >&2
exit 1
