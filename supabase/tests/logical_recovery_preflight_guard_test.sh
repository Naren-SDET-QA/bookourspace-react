#!/usr/bin/env bash
# Regression guards for supabase/recovery/logical_recovery_preflight.sh.
# The psql binary is mocked, so no connection is ever attempted.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PREFLIGHT="$ROOT/supabase/recovery/logical_recovery_preflight.sh"
TMP="$(mktemp -d "${TMPDIR:-/tmp}/bos-recovery-guard-test.XXXXXX")"
trap 'rm -rf "$TMP"' EXIT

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

mkdir -p "$TMP/bin" "$TMP/config"
printf 'not-a-real-certificate\n' > "$TMP/config/ca.pem"
chmod 600 "$TMP/config/ca.pem"
printf '%s\n' 'approved-host:5432:postgres:bos_recovery_readonly:PLACEHOLDER-NOT-A-SECRET' > "$TMP/config/pgpass"
chmod 600 "$TMP/config/pgpass"

cp "$TMP/config/pgpass" "$TMP/config/pgpass-open"
chmod 644 "$TMP/config/pgpass-open"
cp "$TMP/config/pgpass" "$TMP/config/pgpass-target"
ln -s "$TMP/config/pgpass-target" "$TMP/config/pgpass-link"
cp "$TMP/config/ca.pem" "$TMP/config/ca-open.pem"
chmod 644 "$TMP/config/ca-open.pem"

cat > "$TMP/bin/psql" <<'MOCK'
#!/usr/bin/env bash
set -euo pipefail

if [[ "${1:-}" == "--version" ]]; then
  printf '%s\n' 'psql (PostgreSQL) 17.11'
  exit 0
fi

query="${*: -1}"
if [[ "$query" == *'pg_stat_ssl'* ]]; then
  printf '%s\n' "${MOCK_IDENTITY:?}"
  exit 0
fi
if [[ "$query" == *'FROM pg_roles'* ]]; then
  printf '%s\n' "${MOCK_ROLE:?}"
  exit 0
fi
if [[ "$query" == *'aclexplode'* ]]; then
  printf '%s\n' "${MOCK_PRIVS:?}"
  exit 0
fi
printf '%s\n' 'unexpected mock query' >&2
exit 91
MOCK
chmod 700 "$TMP/bin/psql"

GOOD_IDENTITY='postgres|bos_recovery_readonly|bos_recovery_readonly|170011|on|t'
GOOD_ROLE='bos_recovery_readonly|t|f|f|f|f|f'
# public_total|public_unreadable|table_write|sequence_write|schema_create_direct|
# db_temp_direct|auth_usage_direct|auth_select|storage_outside|owned|memberships|rls_blocked
GOOD_PRIVS='120|0|0|0|0|0|0|0|0|0|0|0'

status=0
output=''

run() {
  local identity="${1:-$GOOD_IDENTITY}"
  local role="${2:-$GOOD_ROLE}"
  local privs="${3:-$GOOD_PRIVS}"
  set +e
  output="$(env -i PATH="$TMP/bin:/opt/homebrew/bin:/usr/bin:/bin" \
    BOS_RECOVERY_PROJECT_REF="${PROJECT_REF:-obkfgxjzlscungkhbyvq}" \
    BOS_RECOVERY_HOST="${RHOST:-aws-0-ap-south-1.pooler.supabase.com}" \
    BOS_RECOVERY_PORT='5432' \
    BOS_RECOVERY_DBNAME='postgres' \
    BOS_RECOVERY_DBUSER="${DBUSER:-bos_recovery_readonly.obkfgxjzlscungkhbyvq}" \
    PGPASSFILE="${PFILE:-$TMP/config/pgpass}" \
    PGSSLROOTCERT="${CFILE:-$TMP/config/ca.pem}" \
    ${CHECK_ONLY:+BOS_RECOVERY_CHECK_ONLY=1} \
    MOCK_IDENTITY="$identity" MOCK_ROLE="$role" MOCK_PRIVS="$privs" \
    bash "$PREFLIGHT" 2>&1)"
  status=$?
  set -e
}

expect_block() {
  local label="$1" needle="$2"
  shift 2
  run "$@"
  if [ "$status" -eq 2 ] && grep -Fq "$needle" <<<"$output"; then
    ok "$label"
  else
    bad "$label" "status=$status expected-block:'$needle' output=$(tr '\n' ' ' <<<"$output")"
  fi
}

expect_pass() {
  local label="$1"
  shift
  run "$@"
  if [ "$status" -eq 0 ] && grep -Fq 'PASS:' <<<"$output"; then
    ok "$label"
  else
    bad "$label" "status=$status output=$(tr '\n' ' ' <<<"$output")"
  fi
}

# --- file hygiene -----------------------------------------------------------
first_line="$(head -1 "$PREFLIGHT")"
if [ "$first_line" = '#!/usr/bin/env bash' ]; then
  ok 'preflight shebang is on line 1'
else
  bad 'preflight shebang is on line 1' "got: $first_line"
fi

# The TLS probe must normalize pg_stat_ssl.ssl to t/f. A raw ssl::text cast
# yields 'true'/'false', which the shell gate compares against 't'/'f' and
# therefore rejected every real TLS connection. Guard the SQL shape here so a
# future edit cannot silently reintroduce an unreachable gate.
if grep -Fq 'ssl::text' "$PREFLIGHT"; then
  bad 'TLS probe normalizes pg_stat_ssl to t/f' 'preflight still uses the raw ssl::text cast'
elif grep -Fq "THEN 't' ELSE 'f'" "$PREFLIGHT"; then
  ok 'TLS probe normalizes pg_stat_ssl to t/f'
else
  bad 'TLS probe normalizes pg_stat_ssl to t/f' 'no t/f normalization found in preflight'
fi

# Role-attribute booleans have the same hazard: concatenating rolcanlogin et al
# yields 'true'/'false', so normalize to t/f and guard the SQL shape.
if grep -Fq '|| rolcanlogin' "$PREFLIGHT"; then
  bad 'role attribute probe normalizes booleans to t/f' 'preflight still concatenates raw booleans'
elif grep -Fq 'CASE WHEN rolcanlogin' "$PREFLIGHT"; then
  ok 'role attribute probe normalizes booleans to t/f'
else
  bad 'role attribute probe normalizes booleans to t/f' 'no boolean normalization found in preflight'
fi

# --- configuration gates ----------------------------------------------------
CHECK_ONLY=1 expect_pass 'configuration-only mode validates without connecting'
if [ "$status" -eq 0 ] && grep -Fq 'NO_ARTIFACT' <<<"$output"; then
  ok 'configuration-only mode reports NO_ARTIFACT'
else
  bad 'configuration-only mode reports NO_ARTIFACT' "output=$(tr '\n' ' ' <<<"$output")"
fi
unset CHECK_ONLY

PROJECT_REF='wrong-project' expect_block 'wrong project ref is rejected' \
  'BOS_RECOVERY_PROJECT_REF must match the approved production project.'
PROJECT_REF=''

PFILE="$TMP/config/pgpass-open" expect_block 'group/world-readable passfile is rejected' \
  'PGPASSFILE must be owner-only'
PFILE=''

PFILE="$TMP/config/pgpass-link" expect_block 'symlinked passfile is rejected' \
  'PGPASSFILE must not be a symlink.'
PFILE=''

cp "$TMP/config/ca.pem" "$TMP/config/ca-writable.pem"
chmod 666 "$TMP/config/ca-writable.pem"
CFILE="$TMP/config/ca-writable.pem" expect_block 'group/world-writable CA is rejected' \
  'PGSSLROOTCERT must not be group/world-writable'
CFILE=''

CFILE="$TMP/config/ca-open.pem" expect_pass 'world-readable CA (mode 644) is accepted'
CFILE=''

DBUSER='bos_recovery_readonly.obkfgxjzlscungkhbyvq' expect_pass 'session-pooler recovery username is accepted'
DBUSER=''

DBUSER='postgres.obkfgxjzlscungkhbyvq' expect_block 'postgres pooler login is refused before connecting' \
  'postgres owner login'
DBUSER=''

DBUSER='cli_login_postgres' expect_block 'incident CLI role is refused before connecting' \
  'incident CLI login role'
DBUSER=''

# --- endpoint/username pairing ---------------------------------------------
RHOST='db.obkfgxjzlscungkhbyvq.supabase.co' DBUSER='bos_recovery_readonly' \
  expect_pass 'direct database host with the bare recovery role is accepted'
DBUSER=''; RHOST=''

RHOST='db.obkfgxjzlscungkhbyvq.supabase.co' DBUSER='bos_recovery_readonly.obkfgxjzlscungkhbyvq' \
  expect_block 'direct host refuses the pooler-suffixed username' \
  'direct database host BOS_RECOVERY_DBUSER'
DBUSER=''; RHOST=''

RHOST='aws-0-ap-south-1.pooler.supabase.com' DBUSER='bos_recovery_readonly' \
  expect_block 'session pooler refuses the bare recovery role' \
  'session pooler BOS_RECOVERY_DBUSER'
DBUSER=''; RHOST=''

RHOST='evil.example.com' expect_block 'unapproved host is refused before connecting' \
  'approved direct database host or Mumbai session pooler host'
RHOST=''

printf '%s\n' 'approved-host:5432:postgres:postgres.obkfgxjzlscungkhbyvq:PLACEHOLDER-NOT-A-SECRET' > "$TMP/config/pgpass-postgres"
chmod 600 "$TMP/config/pgpass-postgres"
PFILE="$TMP/config/pgpass-postgres" expect_block 'postgres passfile usernames are refused before connecting' \
  'PGPASSFILE contains postgres or cli_login_postgres credentials'
PFILE=''

printf '%s\n' 'approved-host:5432:postgres:someone_else:PLACEHOLDER-NOT-A-SECRET' > "$TMP/config/pgpass-other"
chmod 600 "$TMP/config/pgpass-other"
PFILE="$TMP/config/pgpass-other" expect_block 'non-recovery passfile usernames are refused before connecting' \
  'PGPASSFILE has no bos_recovery_readonly username'
PFILE=''

set +e
output="$(env -i PATH="$TMP/bin:/opt/homebrew/bin:/usr/bin:/bin" \
  BOS_RECOVERY_PROJECT_REF='obkfgxjzlscungkhbyvq' \
  BOS_RECOVERY_HOST='aws-0-ap-south-1.pooler.supabase.com' \
  BOS_RECOVERY_PORT='5432' BOS_RECOVERY_DBNAME='postgres' \
  BOS_RECOVERY_DBUSER='bos_recovery_readonly' \
  PGPASSFILE="$TMP/config/pgpass" PGSSLROOTCERT="$TMP/config/ca.pem" \
  MOCK_IDENTITY="$GOOD_IDENTITY" MOCK_ROLE="$GOOD_ROLE" MOCK_PRIVS="$GOOD_PRIVS" \
  bash "$PREFLIGHT" --dry-run 2>&1)"
status=$?
set -e
if [ "$status" -eq 2 ] && grep -Fq 'takes no arguments' <<<"$output"; then
  ok 'any argument (including --dry-run) is rejected'
else
  bad 'any argument (including --dry-run) is rejected' "status=$status output=$(tr '\n' ' ' <<<"$output")"
fi

# --- happy path -------------------------------------------------------------
expect_pass 'compliant role and privileges pass'
for needle in 'ROLE_FLAGS: bos_recovery_readonly|t|f|f|f|f|f' \
  'PRIVILEGE_PROBE:' 'NO_ARTIFACT' 'TLS=verified' 'transaction_read_only=on'; do
  if grep -Fq "$needle" <<<"$output"; then
    ok "pass output contains '$needle'"
  else
    bad "pass output contains '$needle'" "output=$(tr '\n' ' ' <<<"$output")"
  fi
done

# --- identity gates ---------------------------------------------------------
expect_block 'postgres identity is rejected' \
  'Connected role is not bos_recovery_readonly.' \
  'postgres|postgres|postgres|170011|on|t'

expect_block 'SET ROLE from an elevated session is rejected' \
  'Connected session authenticated as a different role' \
  'postgres|bos_recovery_readonly|postgres|170011|on|t'

expect_block 'unverified TLS is rejected' \
  'not using verified TLS.' \
  'postgres|bos_recovery_readonly|bos_recovery_readonly|170011|on|f'

expect_block 'non-read-only session is rejected' \
  'not executed in a read-only transaction.' \
  'postgres|bos_recovery_readonly|bos_recovery_readonly|170011|off|t'

expect_block 'unexpected server version is rejected' \
  'Connected server is not PostgreSQL 17.11.' \
  'postgres|bos_recovery_readonly|bos_recovery_readonly|160009|on|t'

# --- role attribute gates ---------------------------------------------------
expect_block 'NOLOGIN role is rejected' 'must have LOGIN enabled.' \
  "$GOOD_IDENTITY" 'bos_recovery_readonly|f|f|f|f|f|f'
expect_block 'SUPERUSER role is rejected' 'must not be SUPERUSER.' \
  "$GOOD_IDENTITY" 'bos_recovery_readonly|t|t|f|f|f|f'
expect_block 'CREATEROLE role is rejected' 'must not have CREATEROLE.' \
  "$GOOD_IDENTITY" 'bos_recovery_readonly|t|f|t|f|f|f'
expect_block 'CREATEDB role is rejected' 'must not have CREATEDB.' \
  "$GOOD_IDENTITY" 'bos_recovery_readonly|t|f|f|t|f|f'
expect_block 'BYPASSRLS role is rejected' 'must not have BYPASSRLS.' \
  "$GOOD_IDENTITY" 'bos_recovery_readonly|t|f|f|f|t|f'
expect_block 'REPLICATION role is rejected' 'must not have REPLICATION.' \
  "$GOOD_IDENTITY" 'bos_recovery_readonly|t|f|f|f|f|t'
expect_block 'role audit returning another role is rejected' \
  'Effective connected role audit did not return bos_recovery_readonly.' \
  "$GOOD_IDENTITY" 'some_other_role|t|f|f|f|f|f'

# --- effective privilege gates (field-by-field, flags left compliant) -------
expect_block 'table write privilege is rejected' 'role holds table write privileges' \
  "$GOOD_IDENTITY" "$GOOD_ROLE" '120|0|3|0|0|0|0|0|0|0|0|0'
expect_block 'sequence advance privilege is rejected' 'only SELECT was approved' \
  "$GOOD_IDENTITY" "$GOOD_ROLE" '120|0|0|1|0|0|0|0|0|0|0|0'
expect_block 'unreadable public table is rejected' 'recovery scope is incomplete' \
  "$GOOD_IDENTITY" "$GOOD_ROLE" '120|2|0|0|0|0|0|0|0|0|0|0'
expect_block 'direct schema CREATE grant is rejected' 'direct CREATE grant on a schema' \
  "$GOOD_IDENTITY" "$GOOD_ROLE" '120|0|0|0|1|0|0|0|0|0|0|0'
expect_block 'direct database TEMP grant is rejected' 'direct TEMP grant' \
  "$GOOD_IDENTITY" "$GOOD_ROLE" '120|0|0|0|0|1|0|0|0|0|0|0'
expect_block 'direct auth schema USAGE is rejected' 'direct USAGE grant on schema auth' \
  "$GOOD_IDENTITY" "$GOOD_ROLE" '120|0|0|0|0|0|1|0|0|0|0|0'
expect_block 'readable auth relation is rejected' 'auth is out of scope' \
  "$GOOD_IDENTITY" "$GOOD_ROLE" '120|0|0|0|0|0|0|1|0|0|0|0'
expect_block 'readable non-allowlisted storage relation is rejected' 'outside buckets/objects' \
  "$GOOD_IDENTITY" "$GOOD_ROLE" '120|0|0|0|0|0|0|0|1|0|0|0'
expect_block 'role owning a relation is rejected' 'it must own nothing' \
  "$GOOD_IDENTITY" "$GOOD_ROLE" '120|0|0|0|0|0|0|0|0|1|0|0'
expect_block 'role membership is rejected' 'is a member of' \
  "$GOOD_IDENTITY" "$GOOD_ROLE" '120|0|0|0|0|0|0|0|0|0|1|0'
expect_block 'RLS-unreachable in-scope table is rejected' 'recovery cannot be complete' \
  "$GOOD_IDENTITY" "$GOOD_ROLE" '120|0|0|0|0|0|0|0|0|0|0|4'

# --- mock integrity ---------------------------------------------------------
if [ "$fail_count" -eq 0 ]; then
  printf 'PASS: %s guard checks passed\n' "$pass_count"
  exit 0
fi
printf 'FAIL: %s of %s guard checks failed\n' "$fail_count" "$((pass_count + fail_count))" >&2
exit 1
