#!/usr/bin/env bash
# BookOurSpace logical recovery preflight.
#
# Local-only control plane. It never creates a dump, restores data, changes
# hosted roles/grants, or prints credential/passfile contents. The password is
# read by libpq only through the owner-protected PGPASSFILE.
#
# Fail-closed gates, in order:
#   1. no arguments, no Supabase CLI opt-in (see the CLI guard below)
#   2. psql 17 present
#   3. pinned project ref / approved endpoint (direct DB host or session
#      pooler) / port / database / role
#   4. owner-only passfile (not a symlink) and verified CA present
#   5. identity: exact effective role, exact session role, PG 17.11, verified
#      TLS, read-only transaction
#   6. role attributes: LOGIN on; SUPERUSER, CREATEROLE, CREATEDB, BYPASSRLS,
#      REPLICATION off
#   7. effective privileges: no write access in the approved recovery scope, no
#      auth access, no storage access outside buckets/objects, no membership,
#      no ownership, no direct schema CREATE
#   8. RLS completeness: no in-scope table is unreachable because of RLS
#
# Gate 7 deliberately measures has_table_privilege/has_sequence_privilege
# instead of trusting role flags: a NOLOGIN/NOSUPERUSER role can still hold
# object grants.

set -euo pipefail
umask 077

EXPECTED_REF='obkfgxjzlscungkhbyvq'
# Two approved endpoints. The direct host is required for the end-to-end TLS
# proof: Supavisor terminates TLS at the pooler, so a pooler backend reports
# pg_stat_ssl.ssl = false and this script cannot certify transport encryption
# from the server side. The pooler remains accepted only where that limitation
# is explicitly reported; it will fail the TLS gate rather than pass unverified.
EXPECTED_POOLER_HOST='aws-0-ap-south-1.pooler.supabase.com'
EXPECTED_DIRECT_HOST='db.obkfgxjzlscungkhbyvq.supabase.co'
EXPECTED_PORT='5432'
EXPECTED_DB='postgres'
EXPECTED_ROLE='bos_recovery_readonly'
EXPECTED_SERVER_VERSION_NUM='170011'

fail() {
  printf 'BLOCKED: %s\n' "$1" >&2
  exit 2
}

# Fail-closed CLI guard. This control plane never invokes the Supabase CLI.
# Supabase CLI 2.117.0 prints `Initialising login role...` and calls its hosted
# createLoginRole API before doing "local" work, and `db dump --dry-run` then
# prints a generated PGPASSWORD. Dry-run is therefore not a read-only mode, and
# no argument or environment variable may opt this script into it.
[ "$#" -eq 0 ] || fail 'this preflight takes no arguments; it never runs Supabase CLI commands (including db dump --dry-run).'
if [ -n "${BOS_RECOVERY_SUPABASE_CLI:-}" ] || [ -n "${BOS_RECOVERY_ALLOW_DUMP:-}" ]; then
  fail 'BOS_RECOVERY_SUPABASE_CLI / BOS_RECOVERY_ALLOW_DUMP are not supported; this preflight never runs the Supabase CLI.'
fi

command -v psql >/dev/null 2>&1 || fail 'psql 17 is required.'
psql --version | grep -Eq 'PostgreSQL\).*17\.' || fail 'PostgreSQL 17 client is required.'
command -v python3 >/dev/null 2>&1 || fail 'python3 is required to classify the passfile without printing secrets.'

PROJECT_REF="${BOS_RECOVERY_PROJECT_REF:-}"
HOST="${BOS_RECOVERY_HOST:-}"
PORT="${BOS_RECOVERY_PORT:-}"
DBNAME="${BOS_RECOVERY_DBNAME:-}"
DBUSER="${BOS_RECOVERY_DBUSER:-}"
PASSFILE="${PGPASSFILE:-}"
ROOTCERT="${PGSSLROOTCERT:-}"

[ "$PROJECT_REF" = "$EXPECTED_REF" ] || fail 'BOS_RECOVERY_PROJECT_REF must match the approved production project.'
case "$HOST" in
  "$EXPECTED_DIRECT_HOST"|"$EXPECTED_POOLER_HOST") ;;
  *) fail 'BOS_RECOVERY_HOST must be the approved direct database host or Mumbai session pooler host.' ;;
esac
[ "$PORT" = "$EXPECTED_PORT" ] || fail 'BOS_RECOVERY_PORT must be 5432 session mode.'
[ "$DBNAME" = "$EXPECTED_DB" ] || fail 'BOS_RECOVERY_DBNAME must be postgres.'
[ "$DBUSER" != *:* ] || fail 'BOS_RECOVERY_DBUSER must not contain a credential-bearing value.'

# Session pooler logins are role.project-ref; the database role after connect
# must still be bos_recovery_readonly. The postgres owner login and the
# incident CLI role are never an approved recovery identity.
POOLER_RECOVERY_USER="${EXPECTED_ROLE}.${EXPECTED_REF}"
POOLER_POSTGRES_USER="postgres.${EXPECTED_REF}"
POOLER_CLI_USER="cli_login_postgres.${EXPECTED_REF}"
case "$DBUSER" in
  "$EXPECTED_ROLE"|"$POOLER_RECOVERY_USER") ;;
  postgres|"$POOLER_POSTGRES_USER")
    fail 'BOS_RECOVERY_DBUSER is the postgres owner login; bos_recovery_readonly is required. No connection was opened.'
    ;;
  cli_login_postgres|"$POOLER_CLI_USER")
    fail 'BOS_RECOVERY_DBUSER is the incident CLI login role; it is never an approved recovery identity. No connection was opened.'
    ;;
  *)
    fail 'BOS_RECOVERY_DBUSER must be bos_recovery_readonly or bos_recovery_readonly.<project-ref> for the session pooler.'
    ;;
esac

# Endpoint/username pairing. Supavisor needs the tenant identifier, so the
# pooler username is role.project-ref. A direct database connection has no
# tenant concept and must use the bare role name; a suffixed username there
# would be a different (nonexistent) role, so refuse it before connecting.
if [ "$HOST" = "$EXPECTED_POOLER_HOST" ]; then
  [ "$DBUSER" = "$POOLER_RECOVERY_USER" ] || \
    fail 'On the session pooler BOS_RECOVERY_DBUSER must be bos_recovery_readonly.<project-ref>.'
else
  [ "$DBUSER" = "$EXPECTED_ROLE" ] || \
    fail 'On the direct database host BOS_RECOVERY_DBUSER must be bos_recovery_readonly without a project-ref suffix.'
fi
[ -n "$PASSFILE" ] || fail 'PGPASSFILE must point to the owner-protected password file.'
[ -f "$PASSFILE" ] || fail 'PGPASSFILE does not exist.'
[ ! -L "$PASSFILE" ] || fail 'PGPASSFILE must not be a symlink.'

file_mode() {
  stat -f '%Lp' "$1" 2>/dev/null || stat -c '%a' "$1" 2>/dev/null
}

PASS_MODE="$(file_mode "$PASSFILE")"

case "$PASS_MODE" in
  600|400|200) ;;
  *) fail 'PGPASSFILE must be owner-only (mode 600, 400, or 200).' ;;
esac

[ -n "$ROOTCERT" ] || fail 'PGSSLROOTCERT must point to the downloaded Supabase CA.'
[ -f "$ROOTCERT" ] || fail 'PGSSLROOTCERT does not exist.'
[ ! -L "$ROOTCERT" ] || fail 'PGSSLROOTCERT must not be a symlink.'

CERT_MODE="$(file_mode "$ROOTCERT")"
# A TLS CA is not a secret. World-readable (644/444) is the normal install
# mode; group/world-writable modes are refused.
case "$CERT_MODE" in
  600|400|640|440|644|444) ;;
  *) fail 'PGSSLROOTCERT must not be group/world-writable (mode 600, 400, 644, 444, 640, or 440).' ;;
esac

# Classify passfile usernames without printing passwords. A file that still
# holds the postgres owner or incident CLI login is never an approved recovery
# credential, even when BOS_RECOVERY_DBUSER is already the recovery role.
PASSFILE_CLASS="$(python3 - "$PASSFILE" "$EXPECTED_ROLE" "$EXPECTED_REF" <<'PY'
import sys
path, role, ref = sys.argv[1], sys.argv[2], sys.argv[3]
allowed = {role, f'{role}.{ref}'}
forbidden = {'postgres', f'postgres.{ref}', 'cli_login_postgres', f'cli_login_postgres.{ref}'}
users = []
try:
    with open(path, encoding='utf-8', errors='replace') as handle:
        for raw in handle:
            line = raw.strip()
            if not line or line.startswith('#'):
                continue
            parts = line.split(':', 4)
            if len(parts) < 4:
                print('PARSE')
                raise SystemExit(0)
            users.append(parts[3])
except OSError:
    print('UNREADABLE')
    raise SystemExit(0)
if not users:
    print('EMPTY')
    raise SystemExit(0)
if any(user in forbidden for user in users):
    print('FORBIDDEN')
    raise SystemExit(0)
if any(user not in allowed for user in users):
    print('UNEXPECTED')
    raise SystemExit(0)
if not any(user in allowed for user in users):
    print('MISSING')
    raise SystemExit(0)
print('OK')
PY
)"
case "$PASSFILE_CLASS" in
  OK) ;;
  FORBIDDEN)
    fail 'PGPASSFILE contains postgres or cli_login_postgres credentials; bos_recovery_readonly is required. No connection was opened.'
    ;;
  UNEXPECTED|MISSING|EMPTY)
    fail 'PGPASSFILE has no bos_recovery_readonly username. No connection was opened.'
    ;;
  *)
    fail 'PGPASSFILE usernames could not be classified. No connection was opened.'
    ;;
esac

# Configuration-only mode: validate every local input without opening a
# connection. Useful before the owner has the password/CA in place.
if [ "${BOS_RECOVERY_CHECK_ONLY:-0}" = '1' ]; then
  printf 'PASS: configuration only (no connection attempted)\n'
  printf 'CONFIG: project_ref=%s host=%s port=%s database=%s user=%s passfile_mode=%s ca_present=%s ca_mode=%s\n' \
    "$PROJECT_REF" "$HOST" "$PORT" "$DBNAME" "$DBUSER" "$PASS_MODE" \
    "$([ -f "$ROOTCERT" ] && echo yes || echo no)" "$CERT_MODE"
  printf '%s\n' 'NO_ARTIFACT: no database connection, pg_dump, or pg_restore was attempted.'
  exit 0
fi

CONNINFO="host=$HOST port=$PORT dbname=$DBNAME user=$DBUSER sslmode=verify-full sslrootcert=$ROOTCERT"

export PGPASSFILE="$PASSFILE"
export PGSSLROOTCERT="$ROOTCERT"
export PGSSLMODE=verify-full
export PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=30000'

# Gate 5 — identity. Explicitly enforce a read-only transaction for the query.
# session_user is checked as well: an elevated login that SET ROLE to the
# recovery role must not pass as an owner-only connection.
ROW="$(psql "$CONNINFO" -X -A -t -q -w -v ON_ERROR_STOP=1 -c \
  "BEGIN READ ONLY;
   SELECT current_database()
     || '|' || current_user
     || '|' || session_user
     || '|' || current_setting('server_version_num')
     || '|' || current_setting('transaction_read_only')
     || '|' || CASE
          WHEN coalesce(
            (SELECT ssl
             FROM pg_stat_ssl
             WHERE pid = pg_backend_pid()),
            false
          ) THEN 't' ELSE 'f'
        END;
   COMMIT;" \
  || true)"

[ -n "$ROW" ] || fail 'TLS/read-only identity query failed; no dump was attempted.'

IFS='|' read -r actual_db actual_user actual_session_user server_version read_only ssl_enabled <<EOF
$ROW
EOF

[ "$actual_db" = "$EXPECTED_DB" ] || fail 'Connected database identity did not match postgres.'
[ "$actual_user" = "$EXPECTED_ROLE" ] || fail 'Connected role is not bos_recovery_readonly.'
[ "$actual_session_user" = "$EXPECTED_ROLE" ] || fail 'Connected session authenticated as a different role (SET ROLE is not accepted).'
[ "$server_version" = "$EXPECTED_SERVER_VERSION_NUM" ] || fail 'Connected server is not PostgreSQL 17.11.'
[ "$read_only" = on ] || fail 'Identity query was not executed in a read-only transaction.'
[ "$ssl_enabled" = t ] || fail 'Connected session is not using verified TLS.'

# Gate 6 — role attributes, all of them, from the effective role itself.
# Booleans are normalized to t/f in SQL: concatenating a boolean yields
# 'true'/'false', which the shell comparisons below would never match.
ROLE_ROW="$(psql "$CONNINFO" -X -A -t -q -w -v ON_ERROR_STOP=1 -c \
  "BEGIN READ ONLY;
   SELECT rolname
     || '|' || CASE WHEN rolcanlogin   THEN 't' ELSE 'f' END
     || '|' || CASE WHEN rolsuper      THEN 't' ELSE 'f' END
     || '|' || CASE WHEN rolcreaterole THEN 't' ELSE 'f' END
     || '|' || CASE WHEN rolcreatedb   THEN 't' ELSE 'f' END
     || '|' || CASE WHEN rolbypassrls  THEN 't' ELSE 'f' END
     || '|' || CASE WHEN rolreplication THEN 't' ELSE 'f' END
   FROM pg_roles
   WHERE rolname = current_user;
   COMMIT;" \
  || true)"

[ -n "$ROLE_ROW" ] || fail 'Could not audit the effective connected role.'

IFS='|' read -r role_name can_login is_super can_createrole can_createdb can_bypassrls can_replicate <<EOF
$ROLE_ROW
EOF

[ "$role_name" = "$EXPECTED_ROLE" ] || fail 'Effective connected role audit did not return bos_recovery_readonly.'
[ "$can_login" = t ] || fail 'bos_recovery_readonly must have LOGIN enabled.'
[ "$is_super" = f ] || fail 'bos_recovery_readonly must not be SUPERUSER.'
[ "$can_createrole" = f ] || fail 'bos_recovery_readonly must not have CREATEROLE.'
[ "$can_createdb" = f ] || fail 'bos_recovery_readonly must not have CREATEDB.'
[ "$can_bypassrls" = f ] || fail 'bos_recovery_readonly must not have BYPASSRLS.'
[ "$can_replicate" = f ] || fail 'bos_recovery_readonly must not have REPLICATION.'

# Gate 7 — effective privileges in the approved recovery scope.
# public     : application data, all tables/sequences read-only.
# storage    : buckets + objects readable; nothing else.
# auth       : unreachable.
# Fields: public_total|public_unreadable|table_write|sequence_write|
#         schema_create_direct|db_temp_direct|auth_usage_direct|
#         auth_select|storage_outside|owned_objects|memberships|rls_blocked
PRIV_ROW="$(psql "$CONNINFO" -X -A -t -q -w -v ON_ERROR_STOP=1 -c \
  "BEGIN READ ONLY;
   SELECT
     (SELECT count(*)
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relkind IN ('r','p','m')) || '|' ||
     (SELECT count(*)
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relkind IN ('r','p','m')
         AND NOT has_table_privilege(current_user, c.oid, 'SELECT')) || '|' ||
     (SELECT count(*)
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname IN ('public','storage','auth')
         AND c.relkind IN ('r','p','m','f')
         AND (has_table_privilege(current_user, c.oid, 'INSERT')
           OR has_table_privilege(current_user, c.oid, 'UPDATE')
           OR has_table_privilege(current_user, c.oid, 'DELETE')
           OR has_table_privilege(current_user, c.oid, 'TRUNCATE')
           OR has_table_privilege(current_user, c.oid, 'REFERENCES')
           OR has_table_privilege(current_user, c.oid, 'TRIGGER'))) || '|' ||
     (SELECT count(*)
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname IN ('public','storage','auth') AND c.relkind = 'S'
         AND (has_sequence_privilege(current_user, c.oid, 'USAGE')
           OR has_sequence_privilege(current_user, c.oid, 'UPDATE'))) || '|' ||
     (SELECT count(*)
        FROM pg_namespace n, aclexplode(n.nspacl) a
       WHERE n.nspname IN ('public','storage','auth','extensions')
         AND a.grantee = current_user::regrole::oid
         AND a.privilege_type = 'CREATE') || '|' ||
     (SELECT count(*)
        FROM pg_database d, aclexplode(d.datacl) a
       WHERE d.datname = current_database()
         AND a.grantee = current_user::regrole::oid
         AND a.privilege_type = 'T') || '|' ||
     (SELECT count(*)
        FROM pg_namespace n, aclexplode(n.nspacl) a
       WHERE n.nspname = 'auth'
         AND a.grantee = current_user::regrole::oid
         AND a.privilege_type = 'USAGE') || '|' ||
     (SELECT count(*)
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'auth' AND c.relkind IN ('r','p','m','f')
         AND has_table_privilege(current_user, c.oid, 'SELECT')) || '|' ||
     (SELECT count(*)
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'storage' AND c.relkind IN ('r','p','m','f')
         AND c.relname NOT IN ('buckets','objects')
         AND has_table_privilege(current_user, c.oid, 'SELECT')) || '|' ||
     (SELECT count(*) FROM pg_class c WHERE c.relowner = current_user::regrole::oid) || '|' ||
     (SELECT count(*) FROM pg_auth_members m WHERE m.member = current_user::regrole::oid) || '|' ||
     (SELECT count(*)
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname IN ('public','storage')
         AND c.relkind IN ('r','p','m')
         AND c.relrowsecurity
         AND c.relowner <> current_user::regrole::oid
         AND NOT EXISTS (
           SELECT 1 FROM pg_policy p
            WHERE p.polrelid = c.oid
              AND p.polcmd IN ('r','*')
              AND (0 = ANY(p.polroles) OR current_user::regrole::oid = ANY(p.polroles))));
   COMMIT;" \
  || true)"

[ -n "$PRIV_ROW" ] || fail 'Privilege probe failed; the role was not certified read-only.'

IFS='|' read -r public_total public_unreadable table_write sequence_write \
  schema_create_direct db_temp_direct auth_usage_direct auth_select \
  storage_outside owned_objects memberships rls_blocked <<EOF
$PRIV_ROW
EOF

[ "$public_unreadable" = 0 ] || fail "recovery scope is incomplete: $public_unreadable of $public_total public table(s) are not readable."
[ "$table_write" = 0 ] || fail "role holds table write privileges on $table_write relation(s) in the recovery scope."
[ "$sequence_write" = 0 ] || fail "role can advance $sequence_write sequence(s); only SELECT was approved."
[ "$schema_create_direct" = 0 ] || fail 'role has a direct CREATE grant on a schema.'
[ "$db_temp_direct" = 0 ] || fail 'role has a direct TEMP grant on the database.'
[ "$auth_usage_direct" = 0 ] || fail 'role has a direct USAGE grant on schema auth.'
[ "$auth_select" = 0 ] || fail "role holds SELECT ACLs on $auth_select auth relation(s); auth is out of scope even where a missing schema USAGE currently makes them unreachable. Revoke those grants through an approved change."
[ "$storage_outside" = 0 ] || fail "role can read $storage_outside storage relation(s) outside buckets/objects."
[ "$owned_objects" = 0 ] || fail "role owns $owned_objects relation(s); it must own nothing."
[ "$memberships" = 0 ] || fail "role is a member of $memberships other role(s)."
[ "$rls_blocked" = 0 ] || fail "recovery cannot be complete: $rls_blocked in-scope table(s) have RLS enabled with no SELECT-applicable policy, and this role is NOBYPASSRLS."

printf 'PASS: project_ref=%s host=%s port=%s database=%s role=%s server=17.11 TLS=verified transaction_read_only=on\n' \
  "$PROJECT_REF" "$HOST" "$PORT" "$actual_db" "$actual_user"

printf 'ROLE_FLAGS: %s\n' "$ROLE_ROW"
printf 'PRIVILEGE_PROBE: public_total=%s public_unreadable=%s table_write=%s sequence_write=%s schema_create=%s db_temp_direct=%s auth_usage=%s auth_select=%s storage_outside=%s owned=%s memberships=%s rls_blocked=%s\n' \
  "$public_total" "$public_unreadable" "$table_write" "$sequence_write" \
  "$schema_create_direct" "$db_temp_direct" "$auth_usage_direct" "$auth_select" \
  "$storage_outside" "$owned_objects" "$memberships" "$rls_blocked"
printf '%s\n' 'NO_ARTIFACT: pg_dump and pg_restore were not invoked.'
