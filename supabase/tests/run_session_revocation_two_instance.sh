#!/usr/bin/env bash
# Local two-instance proof for PostgreSQL session revocation.
# Never contacts hosted Supabase.
set -euo pipefail
export LC_ALL=C LANG=C

TMP_BASE="$(cd "${TMPDIR:-/tmp}" && pwd -P)"
TMP_ROOT="$(mktemp -d "$TMP_BASE/bos-session-revocation.XXXXXX")"
printf '%s\n' "BookOurSpace session revocation scratch" > "$TMP_ROOT/.owned"
PGDATA="$TMP_ROOT/pgdata"
OUT="$TMP_ROOT/output"
mkdir -p "$OUT"
PGPORT="$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1]); s.close()')"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DB=bos_session_revocation

cleanup() {
  if [ -f "$PGDATA/PG_VERSION" ]; then
    pg_ctl -D "$PGDATA" -m fast -w stop >/dev/null 2>&1 || true
  fi
  if [ -f "$TMP_ROOT/.owned" ] \
    && [ "$(cat "$TMP_ROOT/.owned")" = "BookOurSpace session revocation scratch" ] \
    && [ "$(dirname "$TMP_ROOT")" = "$TMP_BASE" ]; then
    rm -rf "$TMP_ROOT"
  else
    echo "Refusing cleanup: scratch ownership marker missing or mismatched ($TMP_ROOT)" >&2
  fi
}
trap cleanup EXIT

initdb -D "$PGDATA" -U postgres --auth=trust > "$OUT/initdb.log" 2>&1
pg_ctl -D "$PGDATA" -o "-p $PGPORT -k $TMP_ROOT -c listen_addresses=127.0.0.1" -l "$OUT/postgres.log" start >/dev/null 2>&1
for _ in $(seq 1 40); do
  psql -h 127.0.0.1 -p "$PGPORT" -U postgres -d postgres -tAc "select 1" >/dev/null 2>&1 && break
  sleep 0.2
done
psql -h 127.0.0.1 -p "$PGPORT" -U postgres -d postgres -q -c "create database $DB;"
psql -h 127.0.0.1 -p "$PGPORT" -U postgres -d "$DB" -q -v ON_ERROR_STOP=1 <<'SQL'
do $$
begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end $$;
grant service_role to postgres;
SQL
psql -h 127.0.0.1 -p "$PGPORT" -U postgres -d "$DB" -v ON_ERROR_STOP=1 -f "$REPO_ROOT/supabase/migrations/20261129100000_application_session_revocations.sql"

URL="postgres://postgres@127.0.0.1:${PGPORT}/${DB}?sslmode=disable"
BOS_SESSION_REVOCATION_TEST_DATABASE_URL="$URL" \
  npx tsx --test "$REPO_ROOT/tests/session-revocation-two-instance.test.mjs"
echo "SESSION REVOCATION TWO-INSTANCE PASS"
