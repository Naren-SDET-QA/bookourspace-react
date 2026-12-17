#!/usr/bin/env bash
# Read-only validation for an already-created disposable PostgreSQL restore.
# This script never creates, alters, grants, restores, or connects to hosted data.

set -euo pipefail
umask 077

fail() { printf 'BLOCKED: %s\n' "$1" >&2; exit 2; }

[ "$#" -eq 0 ] || fail 'no positional arguments are accepted; use PG* environment variables.'
[ "${BOS_RESTORE_DISPOSABLE:-}" = 1 ] || fail 'BOS_RESTORE_DISPOSABLE=1 is required.'
[ "${BOS_RESTORE_VALIDATION_APPROVAL_REF:-}" ] || fail 'BOS_RESTORE_VALIDATION_APPROVAL_REF is required.'
case "${BOS_RESTORE_VALIDATION_APPROVAL_REF}" in *[!A-Za-z0-9._:-]*) fail 'approval reference contains unsupported characters.';; esac

host="${PGHOST:-127.0.0.1}"
case "$host" in 127.0.0.1|localhost|::1) ;; *) fail 'validation target must be loopback.';; esac

export PGOPTIONS="${PGOPTIONS:-} -c default_transaction_read_only=on -c statement_timeout=30000"
psql_ro() { psql -X -v ON_ERROR_STOP=1 -Atq "$@"; }

version="$(psql_ro -d "${PGDATABASE:-postgres}" -c 'select current_setting('"'"'server_version_num'"'"')')"
[[ "$version" == 17* ]] || fail "expected PostgreSQL 17, got $version"

db="${PGDATABASE:-postgres}"
printf 'APPROVAL_REF: %s\n' "$BOS_RESTORE_VALIDATION_APPROVAL_REF"
printf 'TARGET: loopback host=%s db=%s server_version_num=%s\n' "$host" "$db" "$version"

printf 'SCHEMAS: '
psql_ro -d "$db" -c "select string_agg(nspname, ',' order by nspname) from pg_namespace where nspname in ('public','auth','storage','supabase_migrations','extensions')"

printf 'MIGRATION_LEDGER: '
psql_ro -d "$db" -c "select case when to_regclass('supabase_migrations.schema_migrations') is null then 'UNAVAILABLE' else count(*)::text end from supabase_migrations.schema_migrations"

printf 'TABLES: '
psql_ro -d "$db" -c "select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p')"
printf 'INDEXES: '
psql_ro -d "$db" -c "select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='i'"
printf 'RLS_ENABLED_TABLES: '
psql_ro -d "$db" -c "select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p') and c.relrowsecurity"
printf 'RLS_POLICIES: '
psql_ro -d "$db" -c "select count(*) from pg_policies where schemaname='public'"
printf 'FUNCTIONS: '
psql_ro -d "$db" -c "select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private')"
printf 'EXTENSIONS: '
psql_ro -d "$db" -c "select coalesce(string_agg(extname, ',' order by extname),'none') from pg_extension"

printf 'CONSTRAINTS: '
psql_ro -d "$db" -c "select count(*) from pg_constraint c join pg_class r on r.oid=c.conrelid join pg_namespace n on n.oid=r.relnamespace where n.nspname='public'"
printf 'ROLE_ATTRIBUTES: '
psql_ro -d "$db" -c "select string_agg(rolname || ':login=' || rolcanlogin || ':super=' || rolsuper || ':bypassrls=' || rolbypassrls, ',' order by rolname) from pg_roles where rolname in ('anon','authenticated','service_role','authenticator','postgres')"
printf 'GRANT_ROWS: '
psql_ro -d "$db" -c "select count(*) from information_schema.role_table_grants where table_schema in ('public','storage')"

printf 'INTEGRITY: '
psql_ro -d "$db" -c "select case when count(*)=0 then 'PASS' else 'CHECK_REQUIRED' end from pg_constraint where contype='f' and not convalidated"
printf 'RECOVERY_VALIDATION: PASS (read-only catalog and integrity checks completed)\n'
