#!/usr/bin/env bash
set -euo pipefail
# Production-schema installer wrapper.
# Owner decision: obkfgxjzlscungkhbyvq is the shared production + development
# project. Legacy/retired refs and placeholders are still refused.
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
  ezrxykyocgbolpaebnqx|sfoizxarbljhldmkgsma|REPLACE_WITH_*|__PRODUCTION_*)
    fail 'Refusing a retired or placeholder project as production.'
    ;;
esac
[[ "$PROD_REF" == 'obkfgxjzlscungkhbyvq' ]] \
  || fail 'BOS_PRODUCTION_SUPABASE_PROJECT_ID must be the shared project obkfgxjzlscungkhbyvq.'

# The double-apply preflight is a mandatory step of this apply path, not a
# review nicety. It runs only against a loopback restore replica of the
# pre-apply state (a hosted URL is refused by the preflight itself) and it has
# no skip flag: --apply cannot proceed without it. Without it, a second apply of
# the single-shot 20261129100000 file fails midway on hosted with
# 'policy ... already exists'.
PREFLIGHT_SCRIPT='scripts/migration-apply-preflight.mjs'
# Keep this list identical to PENDING_FILES in
# supabase/tests/validate_pending_production_migrations.sh.
PENDING_FILES=(
  supabase/migrations/20261129100000_application_session_revocations.sql
  supabase/migrations/20261130120000_advertisement_campaigns.sql
  supabase/migrations/20261201000000_pin_catalog_function_search_paths.sql
  supabase/migrations/20261203050000_gate_public_stay_quote_and_calendar.sql
  supabase/migrations/20261203120000_pin_business_helper_search_paths.sql
  supabase/migrations/20261204120000_ad_public_projection_security_invoker.sql
  supabase/migrations/20261205123000_stay_confirmation_grants_forward.sql
  supabase/migrations/20261205124500_stay_confirm_booking_revoke_authenticated.sql
  supabase/migrations/20261205140000_authenticated_rpc_search_path_conformance.sql
  supabase/migrations/20261206120000_guard_booking_money_columns.sql
  supabase/migrations/20261206130000_pg_partial_refund_settlement.sql
  supabase/migrations/20261206140000_bound_refund_and_claim_amounts.sql
  supabase/migrations/20261213090000_bind_stay_property_listing_ownership.sql
  supabase/migrations/20261214120000_service_booking_transition_rpc.sql
  supabase/migrations/20261214130000_legacy_payment_ledger_rpc.sql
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

# Per-migration approval is enforced immediately before any file would run.
# This wrapper still stops below instead of applying; execution remains
# owner-gated, but --apply cannot reach the stop without individual approval.
if [[ "$MODE" == '--apply' ]]; then
  APPROVALS_FILE="${BOS_MIGRATION_APPROVALS:-}"
  [[ -n "$APPROVALS_FILE" ]] || fail '--apply requires BOS_MIGRATION_APPROVALS pointing at the owner per-migration approval evidence. No hosted write was attempted.'
  [[ -f "$APPROVALS_FILE" ]] || fail "BOS_MIGRATION_APPROVALS does not exist: $APPROVALS_FILE. No hosted write was attempted."
  [[ -f 'scripts/validate-migration-approval.mjs' ]] || fail 'Per-migration approval guard is missing. No hosted write was attempted.'
  for file in "${PENDING_FILES[@]}"; do
    node scripts/validate-migration-approval.mjs --migration "$file" --approvals "$APPROVALS_FILE" \
      || fail "Per-migration approval refused $(basename "$file"). No hosted write was attempted."
  done
  printf 'approvals     : every pending file individually authorized (execution still owner-gated)\n'
fi

fail "Production installer stopped before $MODE. Owner must approve backup then apply against $PROD_REF. Never supabase db push. Never use install_mumbai_migrations.sh against production."
