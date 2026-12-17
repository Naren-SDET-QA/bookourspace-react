#!/usr/bin/env bash
# Disposable PostgreSQL 17 restore rehearsal.
#
# Restores a local custom-format dump into a throwaway loopback cluster this
# process creates and then destroys. It never connects to hosted Supabase,
# never restores onto ports 55440/55442, and never prints dump contents.

set -euo pipefail
umask 077
export LC_ALL=C LANG=C

fail() {
  printf 'BLOCKED: %s\n' "$1" >&2
  exit 2
}

[ "$#" -eq 0 ] || fail 'this rehearsal takes no arguments; pass the dump path in BOS_RESTORE_DUMP.'
[ "${BOS_RESTORE_DISPOSABLE:-}" = '1' ] || fail 'BOS_RESTORE_DISPOSABLE=1 is required so this never targets a shared cluster.'

DUMP="${BOS_RESTORE_DUMP:-${BOS_RESTORE_PGDMP:-}}"
[ -n "$DUMP" ] || fail 'BOS_RESTORE_DUMP or BOS_RESTORE_PGDMP must be a local custom-format dump path.'
case "$DUMP" in
  *://*|postgresql://*|postgres://*)
    fail 'BOS_RESTORE_DUMP must be a filesystem path, not a URL or DSN.'
    ;;
esac
[ -f "$DUMP" ] || fail 'BOS_RESTORE_DUMP does not exist.'
[ ! -L "$DUMP" ] || fail 'BOS_RESTORE_DUMP must not be a symlink.'

command -v initdb >/dev/null 2>&1 || fail 'PostgreSQL 17 initdb is required.'
command -v pg_ctl >/dev/null 2>&1 || fail 'PostgreSQL 17 pg_ctl is required.'
command -v pg_restore >/dev/null 2>&1 || fail 'PostgreSQL 17 pg_restore is required.'
pg_restore --version | grep -Eq 'PostgreSQL\).*17\.' || fail 'PostgreSQL 17 pg_restore is required.'

header="$(dd if="$DUMP" bs=5 count=1 2>/dev/null || true)"
[ "$header" = 'PGDMP' ] || fail 'BOS_RESTORE_DUMP is not a PostgreSQL custom-format archive.'

# Approval gate. The owner must record an approval reference for this specific
# rehearsal before any disposable cluster is created. The reference is not a
# secret; it names the review record (change id / ticket / date). Without it the
# rehearsal fails closed even when a valid dump and the disposable flag are set.
APPROVAL_REF="${BOS_RESTORE_APPROVAL_REF:-}"
[ -n "$APPROVAL_REF" ] || fail 'BOS_RESTORE_APPROVAL_REF must name the recorded owner approval; the rehearsal never runs without one.'
case "$APPROVAL_REF" in
  *[!A-Za-z0-9._:-]*) fail 'BOS_RESTORE_APPROVAL_REF must contain only A-Za-z0-9 . _ : - characters.' ;;
esac
[ "${#APPROVAL_REF}" -ge 6 ] || fail 'BOS_RESTORE_APPROVAL_REF must be at least 6 characters.'
[ "${#APPROVAL_REF}" -le 120 ] || fail 'BOS_RESTORE_APPROVAL_REF must be at most 120 characters.'
printf 'APPROVAL_REF: %s\n' "$APPROVAL_REF"

OWNERSHIP_MARKER='BookOurSpace disposable PostgreSQL restore rehearsal'
TMP="$(mktemp -d "${TMPDIR:-/tmp}/bos-restore-rehearsal.XXXXXX")"
printf '%s\n' "$OWNERSHIP_MARKER" > "$TMP/.bos-pg-owned"
PGDATA="$TMP/pgdata"
LOGDIR="$TMP/output"
DOCKER_NAME=''
mkdir -p "$LOGDIR"

cleanup() {
  if [ -n "$DOCKER_NAME" ]; then
    docker rm -f "$DOCKER_NAME" >/dev/null 2>&1 || true
  fi
  if [ -d "$PGDATA" ] && [ -f "$PGDATA/PG_VERSION" ]; then
    pg_ctl -D "$PGDATA" -m immediate -w stop >/dev/null 2>&1 || true
  fi
  if [ -f "$TMP/.bos-pg-owned" ] && grep -Fxq "$OWNERSHIP_MARKER" "$TMP/.bos-pg-owned"; then
    rm -rf "$TMP"
  fi
}
trap cleanup EXIT

PORT="$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1]); s.close()')"
case "$PORT" in
  55440|55442) fail 'refusing a restore port reserved for the shared development/fixture database.' ;;
esac

wait_for_loopback_postgres() {
  local deadline=$((SECONDS + 60))
  while (( SECONDS < deadline )); do
    if psql -h 127.0.0.1 -p "$PORT" -U postgres -d postgres -Atqc 'select 1' >/dev/null 2>&1; then
      return 0
    fi
    sleep 0.25
  done
  fail "disposable PostgreSQL 17 on 127.0.0.1:${PORT} did not accept connections in time"
}

if ! initdb -D "$PGDATA" -U postgres --auth=trust >"$LOGDIR/initdb.out" 2>"$LOGDIR/initdb.err"; then
  if ! grep -Eqi 'shmget|shared memory' "$LOGDIR/initdb.err"; then
    cat "$LOGDIR/initdb.err" >&2
    fail 'initdb failed before the restore rehearsal cluster started.'
  fi
  command -v docker >/dev/null 2>&1 || fail 'host SHMMNI is exhausted and docker is required for the disposable restore cluster.'
  DOCKER_NAME="bos-restore-$$-${PORT}"
  docker run -d --name "$DOCKER_NAME" \
    -e POSTGRES_HOST_AUTH_METHOD=trust \
    -e POSTGRES_USER=postgres \
    -p "127.0.0.1:${PORT}:5432" \
    postgres:17 \
    -c wal_level=logical >/dev/null
  wait_for_loopback_postgres
else
  # macOS may have a very small SysV shared-memory budget. Keep this cluster
  # isolated and use mmap-backed PostgreSQL memory so the native disposable
  # path does not depend on Docker or host-wide shared-memory changes.
  if ! pg_ctl -D "$PGDATA" \
    -o "-p $PORT -k $TMP -c listen_addresses=127.0.0.1 -c shared_memory_type=mmap -c dynamic_shared_memory_type=mmap" \
    -l "$LOGDIR/postgres.log" -w start >/dev/null 2>&1; then
    if grep -Eqi 'shmget|shared memory|dynamic_shared_memory_type|shared_memory_type' "$LOGDIR/postgres.log" 2>/dev/null; then
      command -v docker >/dev/null 2>&1 || fail 'native PostgreSQL start is blocked by host shared-memory limits; Docker is unavailable.'
      DOCKER_NAME="bos-restore-$$-${PORT}"
      docker run -d --name "$DOCKER_NAME" \
        -e POSTGRES_HOST_AUTH_METHOD=trust \
        -e POSTGRES_USER=postgres \
        -p "127.0.0.1:${PORT}:5432" \
        postgres:17 -c wal_level=logical >/dev/null
      wait_for_loopback_postgres
    else
      cat "$LOGDIR/postgres.log" >&2
      fail 'disposable PostgreSQL failed to start; restore was not attempted.'
    fi
  fi
fi

psql -h 127.0.0.1 -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -c 'create database bos_restore_rehearsal;'
# Privileges and owners in a hosted dump are not replayed here: this rehearsal
# proves the archive is restorable onto PostgreSQL 17, not hosted-faithful ACLs.
# Stub the API roles policies reference so --no-acl dumps can still load.
psql -h 127.0.0.1 -p "$PORT" -U postgres -d bos_restore_rehearsal -v ON_ERROR_STOP=1 -q <<'SQL'
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin bypassrls;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticator') then
    create role authenticator nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'supabase_admin') then
    create role supabase_admin nologin bypassrls;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    create role supabase_auth_admin nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'supabase_storage_admin') then
    create role supabase_storage_admin nologin;
  end if;
end
$$;
SQL
export PGHOST=127.0.0.1 PGPORT="$PORT" PGUSER=postgres
# Hosted dumps include managed schemas the disposable cluster cannot recreate.
# Filter those TOC entries so public/auth/storage rows can still be verified.
# This never targets hosted Supabase.
if ! pg_restore -l "$DUMP" >"$LOGDIR/restore.toc.raw" 2>"$LOGDIR/pg_restore.list.err"; then
  fail 'could not read the dump table of contents; hosted restore was not attempted.'
fi
awk '
  /supabase_vault/ { next }
  /pg_cron/ { next }
  /pg_net/ { next }
  /pg_graphql/ { next }
  /(^|[[:space:]])(realtime|graphql|graphql_public|pgbouncer|vault)([[:space:]]|$)/ { next }
  { print }
' "$LOGDIR/restore.toc.raw" > "$LOGDIR/restore.toc"
restore_rc=0
if ! pg_restore --no-owner --no-acl -L "$LOGDIR/restore.toc" --dbname=bos_restore_rehearsal "$DUMP" \
  >/dev/null 2>"$LOGDIR/pg_restore.err"; then
  restore_rc=$?
fi

VERIFY="$(psql -h 127.0.0.1 -p "$PORT" -U postgres -d bos_restore_rehearsal -X -A -t -q -v ON_ERROR_STOP=1 -c \
  "select current_setting('server_version_num') || '|' ||
          (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relkind in ('r','p')) || '|' ||
          (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relkind in ('r','p') and c.relrowsecurity);")"

IFS='|' read -r version_num public_tables rls_on <<<"$VERIFY"
[[ "$version_num" == 17* ]] || fail 'restored cluster is not PostgreSQL 17.'
if [ "${public_tables:-0}" -le 0 ]; then
  if [ -s "$LOGDIR/pg_restore.err" ]; then
    grep -E 'ERROR:|FATAL:' "$LOGDIR/pg_restore.err" | head -n 20 >&2 || true
  fi
  fail 'restore produced no public tables; hosted restore was not attempted.'
fi

printf 'PASS: disposable PostgreSQL 17 restore rehearsal restored public_tables=%s rls_on=%s server=%s\n' \
  "$public_tables" "$rls_on" "$version_num"
if [ "$restore_rc" -ne 0 ]; then
  warning_count="$(grep -c 'ERROR:' "$LOGDIR/pg_restore.err" 2>/dev/null || true)"
  printf 'RESTORE_WARNINGS: pg_restore_exit=%s error_lines=%s (managed schemas filtered; public tables loaded)\n' \
    "$restore_rc" "$warning_count"
fi
printf '%s\n' 'NO_HOSTED_TARGET: pg_restore ran only against 127.0.0.1 in a process-owned cluster.'
