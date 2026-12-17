#!/usr/bin/env bash
# Hosted ledger reconciliation — prepared to run immediately after authorized
# authentication. This script never applies migrations and never restores.
#
# Forbidden:
#   supabase migration list / --linked / --project-ref without --db-url
#   supabase db query --linked on CLI 2.117.0 (writable /database/query)
#   postgres or cli_login_postgres identities
#   supabase backups restore / db push / functions deploy
#
# Methods (set BOS_LEDGER_METHOD after approval):
#   json-file          owner-exported schema_migrations JSON + reconcile.mjs
#   recovery-psql      bos_recovery_readonly over TLS + compare_migration_history.sh
#   cli-readonly-query Homebrew supabase >= 3.4 `db query --read-only --remote=<ref>`
#   mgmt-migrations    GET /v1/projects/{ref}/database/migrations (database_migrations_read)
#
# Without BOS_LEDGER_READONLY_APPROVED=obkfgxjzlscungkhbyvq this exits 2 and
# prints the exact next commands. It does not open a hosted session.

set -euo pipefail
umask 077
export LC_ALL=C LANG=C

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

EXPECTED_REF='obkfgxjzlscungkhbyvq'
EXPECTED_ROLE='bos_recovery_readonly'
EXPECTED_LOCAL=104
EXPECTED_HOSTED_LEDGER=98
EXPECTED_LOCAL_ONLY=5
EXPECTED_PENDING=7
EXPECTED_PACKAGE=15
EXPECTED_HEAD='20261213090000'
EXPECTED_SERVICES_SHA='056a0f18a8d15093e6e532de9cbbbfa4ae60ce3378219da9f42b42f77f3755c4'
MIN_READONLY_CLI='3.4.0'

fail() {
  printf 'BLOCKED: %s\n' "$1" >&2
  exit 2
}

print_invariants() {
  printf '%s\n' \
    "target_ref=${EXPECTED_REF}" \
    "expected_baseline=local ${EXPECTED_LOCAL} / hosted_ledger ${EXPECTED_HOSTED_LEDGER} / local-only ${EXPECTED_LOCAL_ONLY} / pending ${EXPECTED_PENDING} / hosted-package ${EXPECTED_PACKAGE}" \
    "expected_hosted_head=${EXPECTED_HEAD}" \
    "services_excluded_sha256=${EXPECTED_SERVICES_SHA}" \
    "pitr=excluded"
}

print_prepared_commands() {
  cat <<EOF
PREPARED after authorized authentication (pick one method):

1) json-file (no live DB; owner pastes Dashboard/SQL export off-repo):
   BOS_LEDGER_READONLY_APPROVED=${EXPECTED_REF} \\
   BOS_LEDGER_METHOD=json-file \\
   BOS_LEDGER_HISTORY_JSON=/absolute/path/schema_migrations.json \\
     bash supabase/tests/run_hosted_ledger_reconciliation.sh

2) recovery-psql (preferred catalog path; recovery role only):
   BOS_LEDGER_READONLY_APPROVED=${EXPECTED_REF} \\
   BOS_LEDGER_METHOD=recovery-psql \\
   BOS_DEV_CONFIRM=${EXPECTED_REF} \\
   BOS_DEV_DATABASE_URL='postgres://${EXPECTED_ROLE}.${EXPECTED_REF}@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=require' \\
     bash supabase/tests/run_hosted_ledger_reconciliation.sh
   (DSN must be supplied by the DBA through the secret store; never paste a password in chat.)

3) cli-readonly-query (Homebrew supabase >= ${MIN_READONLY_CLI} only; Database Read only PAT):
   BOS_LEDGER_READONLY_APPROVED=${EXPECTED_REF} \\
   BOS_LEDGER_METHOD=cli-readonly-query \\
   BOS_LEDGER_CLI=/opt/homebrew/Cellar/supabase/3.4.0/bin/supabase \\
     bash supabase/tests/run_hosted_ledger_reconciliation.sh

4) mgmt-migrations (least-privilege ledger; Migrations Read only / database_migrations_read):
   BOS_LEDGER_READONLY_APPROVED=${EXPECTED_REF} \\
   BOS_LEDGER_METHOD=mgmt-migrations \\
   SUPABASE_ACCESS_TOKEN='sbp_fc…scoped-migrations-read-only' \\
     bash supabase/tests/run_hosted_ledger_reconciliation.sh
   (Owner supplies a project-scoped PAT; the token is never printed.)

Do not use PATH supabase 2.117.0, migration list, db query --linked, or postgres/cli_login_postgres.
Homebrew 3.4 \`migration list --remote\` without --password still needs database_write (createLoginRole) — forbidden.
MCP alternative after OAuth: list_migrations (Migrations Read only) on
https://mcp.supabase.com/mcp?project_ref=${EXPECTED_REF}&read_only=true&features=docs%2Cdatabase
then feed the JSON to method json-file.
EOF
}

[ "$#" -eq 0 ] || fail 'this reconciliation takes no arguments.'
case "${BOS_BACKUP_RESTORE:-}${BOS_RECOVERY_SUPABASE_CLI:-}${BOS_RECOVERY_ALLOW_DUMP:-}" in
  '') ;;
  *) fail 'restore/dump/CLI opt-in variables are not supported on the ledger path.' ;;
esac

print_invariants

APPROVED="${BOS_LEDGER_READONLY_APPROVED:-}"
if [ "$APPROVED" != "$EXPECTED_REF" ]; then
  printf '%s\n' 'STATUS: WAITING_FOR_AUTHORIZED_AUTHENTICATION'
  print_prepared_commands
  fail "BOS_LEDGER_READONLY_APPROVED must equal ${EXPECTED_REF}; no hosted session was opened."
fi

METHOD="${BOS_LEDGER_METHOD:-}"
case "$METHOD" in
  json-file|recovery-psql|cli-readonly-query|mgmt-migrations) ;;
  *) fail 'BOS_LEDGER_METHOD must be json-file, recovery-psql, cli-readonly-query, or mgmt-migrations.' ;;
esac

TMP="$(mktemp -d "${TMPDIR:-/tmp}/bos-ledger.XXXXXX")"
trap 'rm -rf "$TMP"' EXIT

classify() {
  local remote_json="$1"
  node "$ROOT/supabase/tests/migration_history_reconcile.mjs" --remote "$remote_json"
  printf '%s\n' "classification_check: local-only remains 5 including 20261216100000 @ ${EXPECTED_SERVICES_SHA}"
  printf '%s\n' "hosted_package_check: bash supabase/tests/validate_pending_production_migrations.sh (15 files; apply still unauthorized)"
}

case "$METHOD" in
  json-file)
    JSON="${BOS_LEDGER_HISTORY_JSON:-}"
    [ -n "$JSON" ] || fail 'BOS_LEDGER_HISTORY_JSON must be an absolute JSON export of schema_migrations.'
    case "$JSON" in /*) ;; *) fail 'BOS_LEDGER_HISTORY_JSON must be an absolute path.' ;; esac
    [ -f "$JSON" ] || fail 'BOS_LEDGER_HISTORY_JSON does not exist.'
    [ ! -L "$JSON" ] || fail 'BOS_LEDGER_HISTORY_JSON must not be a symlink.'
    classify "$JSON"
    ;;
  recovery-psql)
    URL="${BOS_DEV_DATABASE_URL:-${BOS_BACKUP_DATABASE_URL:-}}"
    [ -n "$URL" ] || fail 'recovery-psql requires BOS_DEV_DATABASE_URL from the DBA secret store.'
    case "$URL" in
      *cli_login_postgres*) fail 'cli_login_postgres is never an approved ledger identity.' ;;
      *postgres."$EXPECTED_REF"*|*://postgres:*|*://postgres@*)
        fail 'postgres owner login is not an approved ledger identity.'
        ;;
    esac
    case "$URL" in
      *"${EXPECTED_ROLE}"*) ;;
      *) fail "recovery-psql URL must use ${EXPECTED_ROLE}." ;;
    esac
    [ "${BOS_DEV_CONFIRM:-}" = "$EXPECTED_REF" ] || fail "BOS_DEV_CONFIRM must equal ${EXPECTED_REF}."
    export BOS_BACKUP_KEYCHAIN_SERVICE='bos-nonexistent-ledger-keychain'
    bash "$ROOT/supabase/tests/compare_migration_history.sh"
    ;;
  cli-readonly-query)
    CLI="${BOS_LEDGER_CLI:-}"
    [ -n "$CLI" ] || fail 'BOS_LEDGER_CLI must be the Homebrew supabase >= 3.4 binary; PATH 2.117.0 is refused.'
    [ -x "$CLI" ] || fail 'BOS_LEDGER_CLI is not executable.'
    case "$CLI" in
      *node_modules/supabase*) fail 'npm supabase 2.117.0 is refused for hosted SQL.' ;;
    esac
    VER="$("$CLI" --version 2>/dev/null | awk 'NR==1{print $NF}')"
    python3 - "$VER" "$MIN_READONLY_CLI" <<'PY' || fail "supabase CLI ${VER:-unknown} is below ${MIN_READONLY_CLI}; --read-only hosted query is unavailable."
import sys
def parts(v):
    nums = []
    for piece in v.split('.'):
        digits = ''.join(ch for ch in piece if ch.isdigit())
        nums.append(int(digits or '0'))
    return tuple((nums + [0, 0, 0])[:3])
ver, minv = sys.argv[1], sys.argv[2]
raise SystemExit(0 if parts(ver) >= parts(minv) else 1)
PY
    SQL="select version, coalesce(name,'') as name from supabase_migrations.schema_migrations order by version;"
    # --read-only uses POST /v1/projects/{ref}/database/query/read-only (Management API).
    "$CLI" db query --read-only --remote="$EXPECTED_REF" --output-format json "$SQL" > "$TMP/remote.json"
    classify "$TMP/remote.json"
    ;;
  mgmt-migrations)
    TOKEN="${SUPABASE_ACCESS_TOKEN:-}"
    [ -n "$TOKEN" ] || fail 'mgmt-migrations requires SUPABASE_ACCESS_TOKEN (scoped database_migrations_read; never print it).'
    case "$TOKEN" in
      sbp_*) ;;
      *) fail 'SUPABASE_ACCESS_TOKEN must be a Dashboard scoped PAT (sbp_ prefix).' ;;
    esac
    # GET list-migration-history: database_migrations_read only. No SQL, no createLoginRole.
    HTTP="$(curl -sS -o "$TMP/remote.json" -w '%{http_code}' \
      -H "Authorization: Bearer ${TOKEN}" \
      -H 'Accept: application/json' \
      "https://api.supabase.com/v1/projects/${EXPECTED_REF}/database/migrations")" || fail 'mgmt-migrations request failed before a response.'
    [ "$HTTP" = '200' ] || fail "mgmt-migrations HTTP ${HTTP}; expected 200 from list-migration-history."
    classify "$TMP/remote.json"
    ;;
esac

printf '%s\n' 'PASS: hosted ledger reconciliation completed without migration apply, restore, or credential change.'
