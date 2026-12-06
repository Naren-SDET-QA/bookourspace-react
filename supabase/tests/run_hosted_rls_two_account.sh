#!/usr/bin/env bash
set -euo pipefail
# Hosted two-account RLS verification. Default: BLOCKED (no connection).
# Requires owner yes. Never treats Mumbai as production.

fail() { printf 'BLOCKED: %s\n' "$1" >&2; exit 2; }

APPROVED="${BOS_HOSTED_RLS_APPROVED:-}"
TARGET_KIND="${BOS_HOSTED_RLS_TARGET:-}"
DSN="${BOS_HOSTED_RLS_DATABASE_URL:-}"
REF="${BOS_HOSTED_RLS_PROJECT_REF:-}"

[[ -n "$APPROVED" ]] || fail 'Set BOS_HOSTED_RLS_APPROVED=<project-ref> after owner yes. No hosted connection was opened.'
[[ "$APPROVED" == "$REF" ]] || fail 'BOS_HOSTED_RLS_APPROVED must equal BOS_HOSTED_RLS_PROJECT_REF.'
[[ -n "$DSN" ]] || fail 'BOS_HOSTED_RLS_DATABASE_URL is required for an authorized run.'
[[ "$TARGET_KIND" == 'development' || "$TARGET_KIND" == 'production' ]] \
  || fail 'BOS_HOSTED_RLS_TARGET must be development or production.'

if [[ "$TARGET_KIND" == 'production' ]]; then
  case "$REF" in
    obkfgxjzlscungkhbyvq|ezrxykyocgbolpaebnqx|sfoizxarbljhldmkgsma)
      fail 'Mumbai/legacy refs are not production. Provision a dedicated production project.'
      ;;
  esac
  [[ "${BOS_PRODUCTION_SUPABASE_PROJECT_ID:-}" == "$REF" ]] \
    || fail 'Production RLS target must equal BOS_PRODUCTION_SUPABASE_PROJECT_ID.'
fi

if [[ "$TARGET_KIND" == 'development' && "$REF" != 'obkfgxjzlscungkhbyvq' ]]; then
  fail 'Development RLS target must be the designated Mumbai development ref.'
fi

fail 'Authorized flags are present in this shell template only. This script still stops before opening psql so an accidental run cannot write. Extend after owner yes with BEGIN READ ONLY two-account SELECTs, then ROLLBACK.'
