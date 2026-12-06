#!/usr/bin/env bash
set -euo pipefail
export LC_ALL=C LANG=C

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
# shellcheck disable=SC1091
source "$ROOT/supabase/tests/lib/local_safety.sh"

run_case() {
  local name="$1" expected="$2" script="$3"
  if bash -c "source '$ROOT/supabase/tests/lib/local_safety.sh'; $script" >/dev/null 2>&1; then
    actual=PASS
  else
    actual=FAIL
  fi
  [ "$actual" = "$expected" ] || { printf 'FAIL %s: expected %s got %s\n' "$name" "$expected" "$actual" >&2; exit 1; }
  printf 'PASS %s\n' "$name"
}

run_case 'hosted database variables are cleared' PASS \
  'BOS_MUMBAI_DATABASE_URL=postgresql://hosted.invalid/x; export BOS_MUMBAI_DATABASE_URL; bos_local_safety_prepare; test -z "${BOS_MUMBAI_DATABASE_URL-}"'
run_case 'hosted Supabase URL is rejected' FAIL \
  'VITE_SUPABASE_URL=https://obkfgxjzlscungkhbyvq.supabase.co; export VITE_SUPABASE_URL; bos_local_safety_prepare'
run_case 'non-loopback database URL is rejected' FAIL \
  'BOS_LISTINGS_DATABASE_URL=postgresql://remote.example/db; export BOS_LISTINGS_DATABASE_URL; bos_local_safety_assert_loopback_config'
run_case 'valid loopback configuration is accepted' PASS \
  'VITE_SUPABASE_URL=http://127.0.0.1:54321; BOS_LISTINGS_DATABASE_URL=postgresql://postgres@127.0.0.1:54322/postgres; export VITE_SUPABASE_URL BOS_LISTINGS_DATABASE_URL; bos_local_safety_assert_loopback_config'
run_case 'prepare forces local identifiers' PASS \
  'bos_local_safety_prepare; test "$VITE_SUPABASE_PROJECT_ID" = local && test "$VITE_SUPABASE_DEVELOPMENT_PROJECT_ID" = local && test "$BOS_DISABLE_ENV_FILE_LOADING" = 1'
run_case 'prepare leaves CLI project identifier unset' PASS \
  'SUPABASE_PROJECT_ID=local; export SUPABASE_PROJECT_ID; bos_local_safety_prepare; test -z "${SUPABASE_PROJECT_ID-}"'

