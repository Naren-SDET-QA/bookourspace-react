#!/usr/bin/env bash
# Development-only: run the app with a local PostgreSQL stays database seeded
# from the existing demo catalog. Never used by production start/deploy.
set -euo pipefail

# PostgreSQL 17 aborts startup ("postmaster became multithreaded during
# startup") when the shell has no valid locale. Pin one for this throwaway
# loopback cluster so `npm run dev:local` and `npm run e2e` work from any shell.
export LC_ALL="${LC_ALL:-C}"
export LANG="${LANG:-C}"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA_DIR="${BOS_DEV_DB_DATA_DIR:-$ROOT/.local/stays-db}"
DB_NAME="bookourspace_dev"
DB_PORT="${BOS_DEV_DB_PORT:-55440}"
DB_URL="postgres://postgres@127.0.0.1:${DB_PORT}/${DB_NAME}?sslmode=disable"
MODE="${1:-serve}"

for bin in initdb pg_ctl psql; do
  command -v "$bin" >/dev/null 2>&1 || { echo "[stays-dev] $bin is required (PostgreSQL 15+)." >&2; exit 1; }
done

mkdir -p "$ROOT/.local"
DOCKER_NAME=""
cleanup_stays_docker() {
  if [ -n "$DOCKER_NAME" ]; then
    docker rm -f "$DOCKER_NAME" >/dev/null 2>&1 || true
  fi
}

start_stays_docker() {
  command -v docker >/dev/null 2>&1 || { echo "[stays-dev] host SHMMNI exhausted and docker is required." >&2; exit 1; }
  DOCKER_NAME="bos-stays-dev-$$-${DB_PORT}"
  echo "[stays-dev] host PostgreSQL exhausted SHMMNI; using disposable Docker pgvector/pgvector:pg17 on 127.0.0.1:${DB_PORT}"
  docker run -d --name "$DOCKER_NAME" \
    -e POSTGRES_HOST_AUTH_METHOD=trust \
    -e POSTGRES_USER=postgres \
    -p "127.0.0.1:${DB_PORT}:5432" \
    pgvector/pgvector:pg17 \
    -c wal_level=logical >/dev/null
  trap cleanup_stays_docker EXIT
  ready=0
  for _ in $(seq 1 120); do
    if psql -h 127.0.0.1 -p "$DB_PORT" -U postgres -d postgres -Atqc 'select 1' >/dev/null 2>&1; then
      ready=1
      break
    fi
    sleep 0.25
  done
  [ "$ready" = "1" ] || { echo "[stays-dev] Docker PostgreSQL did not accept connections." >&2; exit 1; }
}

if [ ! -f "$DATA_DIR/PG_VERSION" ]; then
  echo "[stays-dev] creating local cluster at $DATA_DIR"
  if ! initdb -D "$DATA_DIR" -U postgres --auth=trust >/tmp/bos-stays-dev-initdb.log 2>&1; then
    if ! grep -Eqi 'shmget|shared memory' /tmp/bos-stays-dev-initdb.log; then
      cat /tmp/bos-stays-dev-initdb.log >&2
      exit 1
    fi
    start_stays_docker
  fi
fi

if [ -z "$DOCKER_NAME" ]; then
  if ! pg_ctl -D "$DATA_DIR" status >/dev/null 2>&1; then
    echo "[stays-dev] starting PostgreSQL on 127.0.0.1:${DB_PORT}"
    PGCTL_LOG="${DATA_DIR}/postmaster-start.log"
    mkdir -p "$DATA_DIR"
    if ! pg_ctl -D "$DATA_DIR" -o "-p ${DB_PORT} -k /tmp -c listen_addresses=127.0.0.1" -l "$PGCTL_LOG" -w start >/tmp/bos-stays-dev-pgctl.log 2>&1; then
      if grep -Eqi 'shmget|shared memory|No space left on device' "$PGCTL_LOG" /tmp/bos-stays-dev-pgctl.log 2>/dev/null; then
        start_stays_docker
      else
        cat /tmp/bos-stays-dev-pgctl.log >&2
        [ -f "$PGCTL_LOG" ] && tail -n 40 "$PGCTL_LOG" >&2
        exit 1
      fi
    fi
  fi
fi

PSQL=(psql -h 127.0.0.1 -p "$DB_PORT" -U postgres -v ON_ERROR_STOP=1)
"${PSQL[@]}" -d postgres -tAc "select 1 from pg_database where datname='${DB_NAME}'" | grep -q 1 \
  || "${PSQL[@]}" -d postgres -q -c "create database ${DB_NAME}"

if ! "${PSQL[@]}" -d "$DB_NAME" -tAc "select to_regclass('public.stay_properties')" | grep -q stay_properties; then
  echo "[stays-dev] applying baseline schema and all migrations (one time)"
  "${PSQL[@]}" -d "$DB_NAME" -q <<'SQL'
do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema if not exists auth;
grant usage on schema auth to anon, authenticated, service_role;
create table if not exists auth.users (id uuid primary key, email text, raw_user_meta_data jsonb not null default '{}'::jsonb, banned_until timestamptz);
create or replace function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), '')::uuid,
                  nullif(current_setting('test.uid', true), '')::uuid) $$;
create or replace function auth.role() returns text language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
                  nullif(current_setting('test.role', true), ''), 'authenticated') $$;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant execute on function auth.role() to anon, authenticated, service_role;
create extension if not exists pgcrypto;
create extension if not exists btree_gist;
do $$ begin if not exists (select 1 from pg_publication where pubname='supabase_realtime') then create publication supabase_realtime; end if; end $$;
SQL
  "${PSQL[@]}" -d "$DB_NAME" -q -f "$ROOT/supabase/tests/lib/bos_storage_stub.sql"
  "${PSQL[@]}" -d "$DB_NAME" -q -f "$ROOT/supabase/schema_and_rls.sql"
  "${PSQL[@]}" -d "$DB_NAME" -q -c "create table if not exists public._dev_migrations (filename text primary key, applied_at timestamptz not null default now())"
  for migration in "$ROOT"/supabase/migrations/*.sql; do
    "${PSQL[@]}" -d "$DB_NAME" -q -f "$migration" >/dev/null
    "${PSQL[@]}" -d "$DB_NAME" -q -c "insert into public._dev_migrations(filename) values ('$(basename "$migration")') on conflict do nothing"
  done
else
  for migration in "$ROOT"/supabase/migrations/*.sql; do
    name="$(basename "$migration")"
    applied=$("${PSQL[@]}" -d "$DB_NAME" -tAc "select 1 from public._dev_migrations where filename='${name}'")
    if [ "$applied" != "1" ]; then
      echo "[stays-dev] applying new migration ${name}"
      "${PSQL[@]}" -d "$DB_NAME" -q -f "$migration" >/dev/null
      "${PSQL[@]}" -d "$DB_NAME" -q -c "insert into public._dev_migrations(filename) values ('${name}') on conflict do nothing"
    fi
  done
fi

# Match the hosted public media metadata grant used by the stay search query.
# This is applied only to the throwaway loopback database; Storage policies
# and private-document access are never changed.
"${PSQL[@]}" -d "$DB_NAME" -q <<'SQL'
grant select on public.listings to anon, authenticated;
grant select (id, owner_id, parent_type, parent_id, bucket_id, object_path,
              variants, privacy, processing_status, display_order, created_at)
  on public.media_assets to anon, authenticated;
SQL

LOC_COUNT=$("${PSQL[@]}" -d "$DB_NAME" -tAc "select coalesce(to_regclass('public.india_locations')::text, '')")
if [ -n "$LOC_COUNT" ]; then
  LOC_ROWS=$("${PSQL[@]}" -d "$DB_NAME" -tAc "select count(*) from public.india_locations")
  if [ "${LOC_ROWS:-0}" -lt 1000 ]; then
    echo "[stays-dev] seeding India location directory (loopback only)"
    BOS_LISTINGS_DATABASE_URL="$DB_URL" npx tsx "$ROOT/scripts/seed-india-locations.ts"
  fi
fi

COUNT=$("${PSQL[@]}" -d "$DB_NAME" -tAc "select count(*) from public.stay_properties")
if [ "$COUNT" = "0" ]; then
  echo "[stays-dev] seeding the existing demo catalog into the local database"
  BOS_LISTINGS_DATABASE_URL="$DB_URL" npx tsx "$ROOT/scripts/seed-stays-demo.ts"
fi

# Seed the shared local browser harness with explicitly labelled, display-only
# movie rows. The generic Playwright suite uses this same loopback database;
# production discovery never reads these fixtures and the rows are never
# created outside this development-only launcher.
if "${PSQL[@]}" -d "$DB_NAME" -tAc "select to_regclass('public.cinema_screens')" | grep -q cinema_screens; then
  "${PSQL[@]}" -d "$DB_NAME" -q <<'SQL'
delete from public.cinema_screens where id in ('scr-e2e-1', 'scr-e2e-hidden');
insert into public.cinema_screens
  (id, cinema_listing_id, cinema_title, area, screen_name, format, sound_system, total_seats,
   tiers, seat_tiers, wheelchair_seats, showtimes, movie_title, show_date, city, pincode,
   is_visible, cancellation_allowed, cancellation_cutoff_minutes, refund_percent,
   convenience_fee_per_seat, gst_percent, fnb_delivery_enabled, row_version, updated_at)
values
  ('scr-e2e-1', 'movie-hyd-1', 'E2E Multiplex Gachibowli', 'Gachibowli', 'Screen 1 · E2E Laser',
   '4K Laser', 'Dolby Atmos', 80,
   '[{"name":"E2E Prime","rows":["A","B","C"],"price":250}]'::jsonb,
   '[{"id":"prime","name":"E2E Prime","priceMultiplier":1.0,"rows":["A","B","C"],"seatsPerRow":8}]'::jsonb,
   '["A1","A8"]'::jsonb, '["11:15 AM","03:30 PM"]'::jsonb, 'E2E Cinema Feature',
   current_date + 2, 'Hyderabad', '500032', true, true, 120, 80, 28, 18, true, 1, now()),
  ('scr-e2e-hidden', 'movie-hyd-1', 'E2E Multiplex Gachibowli', 'Gachibowli', 'Screen 2 · Hidden',
   '4K Laser', 'Dolby Atmos', 80, '[]'::jsonb, '[]'::jsonb, '["A1"]'::jsonb,
   '["09:00 PM"]'::jsonb, 'E2E Hidden Feature', current_date + 2, 'Hyderabad', '500032',
   false, true, 120, 80, 28, 18, true, 1, now())
on conflict (id) do update set show_date = excluded.show_date, movie_title = excluded.movie_title,
  showtimes = excluded.showtimes, is_visible = excluded.is_visible, updated_at = now();
SQL
fi

export BOS_LISTINGS_DATABASE_URL="$DB_URL"
# Local previews intentionally include clearly marked demo fixtures. Production
# never uses this script; the flag is exported only for this loopback process.
export VITE_ENABLE_DEMO_DATA="${VITE_ENABLE_DEMO_DATA:-true}"
# Explicit local preview opt-in. The catalog seeded above is stored with
# payload.demo=true, and stay search drops demo rows unless this flag is set.
# Without it the Airbnb-style Stay grid falls back to whatever non-demo rows
# happen to exist (locally: photoless test fixtures), so every card renders
# "Photos coming soon". Production never sets this and always drops demo rows.
export BOS_STAY_INCLUDE_DEMO="1"
# The seeded demo catalog is also fully bookable in this local preview so the
# whole Stay journey can be exercised. Production never sets this.
export BOS_STAY_ALLOW_DEMO_BOOKING="1"
echo "[stays-dev] stays database ready: ${DB_URL}"

if [ "$MODE" = "ensure" ]; then
  exit 0
fi

echo "[stays-dev] starting the app (Ctrl+C stops the app; the local database stays for next run)"
# This launcher is development-only. Pin the mode explicitly so a shell that
# happens to export NODE_ENV=production cannot turn the local preview into a
# production process (or vice versa: an unset NODE_ENV must not look like prod).
export NODE_ENV="development"
# Explicit local-only convenience: allow selecting a seeded demo role without a
# password. Never set outside a developer machine; production returns 404.
export BOS_LOCAL_DEV_ALLOW_ROLE_LOGIN="1"
# Local demo password for the seeded username form. This is a launcher-provided
# development credential, not a server fallback: without it the server refuses
# username sign-in entirely.
export BOS_LOCAL_DEV_PASSWORD="${BOS_LOCAL_DEV_PASSWORD:-bookourspace}"
exec npx tsx "$ROOT/server.ts"
