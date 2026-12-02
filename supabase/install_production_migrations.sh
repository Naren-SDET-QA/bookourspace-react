#!/usr/bin/env bash
set -euo pipefail
# Production-schema installer wrapper. Refuses the development Mumbai ref.
# Does not apply. Does not invent BOS_PRODUCTION_SUPABASE_PROJECT_ID.

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
fail() { printf 'BLOCKED: %s\n' "$1" >&2; exit 2; }

MODE="${1:---plan}"
[[ "$MODE" == '--plan' || "$MODE" == '--backup-only' || "$MODE" == '--apply' ]] \
  || fail 'usage: bash supabase/install_production_migrations.sh [--plan|--backup-only|--apply]'

node supabase/tests/migration_manifest.mjs >/dev/null
bash supabase/tests/validate_pending_production_migrations.sh >/dev/null

PROD_REF="${BOS_PRODUCTION_SUPABASE_PROJECT_ID:-}"
[[ -n "$PROD_REF" ]] || fail 'BOS_PRODUCTION_SUPABASE_PROJECT_ID is unset. Do not invent a production ref. Provision the project first.'

case "$PROD_REF" in
  obkfgxjzlscungkhbyvq|ezrxykyocgbolpaebnqx|sfoizxarbljhldmkgsma|REPLACE_WITH_*|__PRODUCTION_*)
    fail 'Refusing a development, retired, or placeholder project as production.'
    ;;
esac

# The double-apply preflight is a mandatory step of this apply path, not a
# review nicety. It runs only against a loopback restore replica of the
# pre-apply state (a hosted URL is refused by the preflight itself) and it has
# no skip flag: --apply cannot proceed without it. Without it, a second apply of
# the single-shot 20261129100000 file fails midway on hosted with
# 'policy ... already exists'.
PREFLIGHT_SCRIPT='scripts/migration-apply-preflight.mjs'
# Keep this list identical to the pending set pinned by
# supabase/tests/validate_pending_production_migrations.sh.
PENDING_FILES=(
  supabase/migrations/20261129100000_application_session_revocations.sql
  supabase/migrations/20261130120000_advertisement_campaigns.sql
)
PREFLIGHT_TARGET="${BOS_MIGRATION_PREFLIGHT_TARGET:-}"
if [[ -n "$PREFLIGHT_TARGET" ]]; then
  [[ -f "$PREFLIGHT_SCRIPT" ]] || fail "Double-apply preflight script is missing: $PREFLIGHT_SCRIPT."
  for file in "${PENDING_FILES[@]}"; do
    node "$PREFLIGHT_SCRIPT" --target "$PREFLIGHT_TARGET" --migration "$file" \
      || fail "Double-apply preflight refused $(basename "$file"). No hosted write was attempted. Point BOS_MIGRATION_PREFLIGHT_TARGET at a loopback restore replica that does not already contain this version, and start a new window only after confirming an earlier attempt did not commit."
  done
  printf 'preflight     : pending files cleared against the loopback replica\n'
elif [[ "$MODE" == '--apply' ]]; then
  fail '--apply requires BOS_MIGRATION_PREFLIGHT_TARGET, the loopback restore replica the double-apply preflight runs against. The preflight is mandatory and cannot be skipped.'
else
  printf 'preflight     : not run (set BOS_MIGRATION_PREFLIGHT_TARGET to a loopback restore replica; mandatory before --apply)\n'
fi

fail "Production installer stopped before $MODE. Owner must approve backup then apply against $PROD_REF. Never supabase db push. Never use install_mumbai_migrations.sh against production."
