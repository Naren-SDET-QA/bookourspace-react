#!/usr/bin/env bash
# Hosted read-only assessment runner.
#
# Requires a passing logical_recovery_preflight.sh (bos_recovery_readonly over
# verified TLS). Never uses postgres, cli_login_postgres, or the Supabase CLI.
# Prints catalog evidence only; it does not dump, restore, or change roles.

set -euo pipefail
umask 077

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

fail() {
  printf 'BLOCKED: %s\n' "$1" >&2
  exit 2
}

[ "$#" -eq 0 ] || fail 'this assessment takes no arguments; it never runs Supabase CLI commands.'
if [ -n "${BOS_RECOVERY_SUPABASE_CLI:-}" ] || [ -n "${BOS_RECOVERY_ALLOW_DUMP:-}" ]; then
  fail 'BOS_RECOVERY_SUPABASE_CLI / BOS_RECOVERY_ALLOW_DUMP are not supported.'
fi

bash "$ROOT/supabase/recovery/logical_recovery_preflight.sh"

HOST="${BOS_RECOVERY_HOST:?}"
PORT="${BOS_RECOVERY_PORT:?}"
DBNAME="${BOS_RECOVERY_DBNAME:?}"
DBUSER="${BOS_RECOVERY_DBUSER:?}"
ROOTCERT="${PGSSLROOTCERT:?}"
PASSFILE="${PGPASSFILE:?}"

CONNINFO="host=$HOST port=$PORT dbname=$DBNAME user=$DBUSER sslmode=verify-full sslrootcert=$ROOTCERT"
export PGPASSFILE="$PASSFILE"
export PGSSLROOTCERT="$ROOTCERT"
export PGSSLMODE=verify-full
export PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=30000'

psql "$CONNINFO" -X -v ON_ERROR_STOP=1 -w \
  -f "$ROOT/supabase/recovery/production_assessment_readonly.sql"

printf '%s\n' 'PASS: hosted read-only assessment completed; no dump, restore, or role change was attempted.'
