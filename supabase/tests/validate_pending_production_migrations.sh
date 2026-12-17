#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
fail() { printf 'BLOCKED: %s\n' "$1" >&2; exit 2; }

SESSION='supabase/migrations/20261129100000_application_session_revocations.sql'
ADS='supabase/migrations/20261130120000_advertisement_campaigns.sql'
CATALOG='supabase/migrations/20261201000000_pin_catalog_function_search_paths.sql'
STAY_GATE='supabase/migrations/20261203050000_gate_public_stay_quote_and_calendar.sql'
BUSINESS='supabase/migrations/20261203120000_pin_business_helper_search_paths.sql'
ADS_VIEW='supabase/migrations/20261204120000_ad_public_projection_security_invoker.sql'
GRANTS='supabase/migrations/20261205123000_stay_confirmation_grants_forward.sql'
REVOKE_PAYMENT_PATH='supabase/migrations/20261205124500_stay_confirm_booking_revoke_authenticated.sql'
CONFORMANCE='supabase/migrations/20261205140000_authenticated_rpc_search_path_conformance.sql'
BOOKING_MONEY_GUARD='supabase/migrations/20261206120000_guard_booking_money_columns.sql'
PARTIAL_REFUND='supabase/migrations/20261206130000_pg_partial_refund_settlement.sql'
AMOUNT_BOUNDS='supabase/migrations/20261206140000_bound_refund_and_claim_amounts.sql'
STAY_BINDING='supabase/migrations/20261213090000_bind_stay_property_listing_ownership.sql'
SERVICE_TRANSITION='supabase/migrations/20261214120000_service_booking_transition_rpc.sql'
LEGACY_LEDGER='supabase/migrations/20261214130000_legacy_payment_ledger_rpc.sql'
REVOKE_AMOUNT_GUARD='supabase/migrations/20261215100000_revoke_amount_guard_execute.sql'
BUILDER_RPC_GRANTS='supabase/migrations/20261215123000_builder_rpc_server_grants.sql'
BUILDER_PROFILE_READ='supabase/migrations/20261215123100_builder_server_profile_read.sql'
SUPER_ADMIN_MONEY_AUDIT='supabase/migrations/20261215124000_super_admin_money_attempt_audit.sql'
SERVICE_BOOKING_CREATE='supabase/migrations/20261216100000_service_booking_creation_rpc.sql'
# All reviewed pending files. The first six carry explicit BEGIN/COMMIT blocks;
# the 2026-12-05 and 2026-12-06 forward files are single idempotent statements.
PENDING_FILES=("$SESSION" "$ADS" "$CATALOG" "$STAY_GATE" "$BUSINESS" "$ADS_VIEW" \
  "$GRANTS" "$REVOKE_PAYMENT_PATH" "$CONFORMANCE" "$BOOKING_MONEY_GUARD" "$PARTIAL_REFUND" "$AMOUNT_BOUNDS" \
  "$STAY_BINDING" "$SERVICE_TRANSITION" "$LEGACY_LEDGER")
TRANSACTIONAL_FILES=("$SESSION" "$ADS" "$CATALOG" "$STAY_GATE" "$BUSINESS" "$ADS_VIEW" "$STAY_BINDING" "$LEGACY_LEDGER")
# Local disposable-DB candidates. SHA-pinned so the package cannot drift, and
# excluded from the reviewed 15-file hosted apply set until owner approval.
LOCAL_ONLY_MIGRATIONS=("$REVOKE_AMOUNT_GUARD" "$BUILDER_RPC_GRANTS" "$BUILDER_PROFILE_READ" "$SUPER_ADMIN_MONEY_AUDIT" "$SERVICE_BOOKING_CREATE")
for file in "${PENDING_FILES[@]}" "${LOCAL_ONLY_MIGRATIONS[@]}"; do
  [[ -f "$file" ]] || fail "missing $file"
done
[ "${#PENDING_FILES[@]}" -eq 15 ] || fail "reviewed hosted pending package must stay at 15 files"
[ "${#LOCAL_ONLY_MIGRATIONS[@]}" -eq 5 ] || fail "local-only migration set must stay at 5 files"

# Portable SHA-256: Linux CI runners provide sha256sum, macOS provides shasum.
# Calling shasum unconditionally made this validator macOS-only and unusable in CI.
sha256_of() {
  local file="$1"
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$file" | awk '{print $1}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$file" | awk '{print $1}'
  else
    fail 'no SHA-256 utility found (need sha256sum or shasum)'
  fi
}

expect_sha() {
  local file="$1" expected="$2"
  local actual
  actual="$(sha256_of "$file")"
  [[ "$actual" == "$expected" ]] || fail "sha256 mismatch $(basename "$file") actual=$actual expected=$expected"
}

expect_sha "$SESSION" '67ca8fd20495ed37a7fa6c5b2014676320de8e1d362dee70256eb7ed611ab6dd'
expect_sha "$ADS" '7107ba715453fa16c525ef95596a1fa925adb9d74eca91453066310e8d16c42f'
expect_sha "$CATALOG" '3f5aabd51431248c4011f19b707002bd4405b5c91df7f7b270e61f424158dcf4'
expect_sha "$STAY_GATE" '38d6f80bce84ddbc9097249bbf551491e3f17c778d640032f2953da0580e7d02'
expect_sha "$BUSINESS" 'f51187c3c98f5f6d2e5053fca01dddb24ebc33bb50a0032138c92d348c4732c1'
expect_sha "$ADS_VIEW" 'f02ff84024e07e074ff54761a7f05fa69d360433937e113e8414a16a551b9e19'
expect_sha "$GRANTS" '1af57701a50145ac11293253eed470da8e5cc02e8b2fca7365cfe84748cc931d'
expect_sha "$REVOKE_PAYMENT_PATH" 'acd576d852d0e8cb564656139573c6236a11db8ae61e6ab876b4785a4a9e51d1'
expect_sha "$CONFORMANCE" '21b57f6f0960d624908438514ca87e41799195d6ccf7f455d0dff7cb8337563a'
expect_sha "$BOOKING_MONEY_GUARD" '1ff90edf3d372a97b9fd6d08bdd719a375aab375bb0b51cd66367240858c5994'
expect_sha "$PARTIAL_REFUND" '0346b860c9b6f72729dc6a11dc6442875a58ce407ae507a22af77d064f1476a7'
expect_sha "$AMOUNT_BOUNDS" '79b6355e32187a6b69def84dbdf4778a7b7e5688e7459d2f5cf5eb850803c3db'
expect_sha "$STAY_BINDING" 'cd9654abc4216a9040c9b423dc19f584c14510f3c16bc2468f6507cff77a72f0'
expect_sha "$SERVICE_TRANSITION" 'be0f409403a07ef0b5e6cbb1b10cf7bd8eb44f47a997f9e50d78c40b93a359b1'
expect_sha "$LEGACY_LEDGER" '029eb0839ca8cc13ed1c792256a84a0fe4051dc242441efd29a6cd2a288e07bb'
expect_sha "$REVOKE_AMOUNT_GUARD" '7a1dc12adbfad4488bec2ff34b8669fc55a0703137bb055196eca81d5b136700'
expect_sha "$BUILDER_RPC_GRANTS" '3a82d29fb831349cdd6e6884736e60c431f5b9420ce601cd87e941e214539e53'
expect_sha "$BUILDER_PROFILE_READ" '87349828353ce8ea98f968700c842f03868856aa66ad8f91b98aacdd25a228fa'
expect_sha "$SUPER_ADMIN_MONEY_AUDIT" '1d025088858472a7fd9820ed82b6f8e7244cb560dc2bb70bf443aa61276e5ab3'
expect_sha "$SERVICE_BOOKING_CREATE" '056a0f18a8d15093e6e532de9cbbbfa4ae60ce3378219da9f42b42f77f3755c4'

for file in "${TRANSACTIONAL_FILES[@]}"; do
  grep -Eiq '^[[:space:]]*begin[[:space:]]*;[[:space:]]*$' "$file" || fail "missing begin: $file"
  grep -Eiq '^[[:space:]]*commit[[:space:]]*;[[:space:]]*$' "$file" || fail "missing commit: $file"
done

grep -Eiq 'create role[[:space:]]+bookourspace_ads_server[[:space:]]+nologin' "$ADS" \
  || fail 'ads role must be created NOLOGIN'
if grep -Eiq 'create[[:space:]]+role' "$SESSION"; then
  fail 'session-revocation migration must not create a role'
fi
if grep -Eiq 'create[[:space:]]+role[^;]*\blogin\b' "$ADS" && ! grep -Eiq 'create[[:space:]]+role[^;]*\bnologin\b' "$ADS"; then
  fail 'pending files must not create a LOGIN role'
fi
grep -F 'private.application_session_revocations' "$SESSION" >/dev/null \
  || fail 'session revocation table must live in private'

# The grant must be on the ownership-bound actor path only; the payment-only
# two-argument function must never receive an authenticated grant.
grep -F 'grant execute on function public.stay_confirm_booking_for_actor(uuid, text, uuid)' "$GRANTS" >/dev/null \
  || fail 'grant migration must grant only the actor-bound confirm function'
if grep -Eiq 'grant[[:space:]]+execute[[:space:]]+on[[:space:]]+function[[:space:]]+public\.stay_confirm_booking\(' "$GRANTS"; then
  fail 'grant migration must not grant the payment-only 2-arg confirm function'
fi

# The payment-only path must be withdrawn from authenticated (statement spans
# two lines, so check the target and the revocation role separately).
grep -Eiq 'revoke[[:space:]]+execute[[:space:]]+on[[:space:]]+function[[:space:]]+public\.stay_confirm_booking\(uuid,[[:space:]]*text\)' "$REVOKE_PAYMENT_PATH" \
  && grep -Eiq 'from[[:space:]]+authenticated' "$REVOKE_PAYMENT_PATH" \
  || fail 'revoke migration must revoke the payment-only path from authenticated'

# The conformance migration must pin pg_catalog-first search paths.
grep -F 'set search_path = pg_catalog, public, pg_temp' "$CONFORMANCE" >/dev/null \
  || fail 'conformance migration must pin pg_catalog, public, pg_temp'

if grep -Eiq 'create[[:space:]]+role[^;]*\blogin\b' "${PENDING_FILES[@]}"; then
  fail 'pending files must not create a LOGIN role'
fi

# Booking payment/verification columns are server-owned: the trigger must
# exist, and client write privileges must be revoked.
grep -F 'guard_booking_money_columns' "$BOOKING_MONEY_GUARD" >/dev/null \
  || fail 'booking money guard trigger is missing'
grep -Eiq 'revoke[[:space:]]+insert,[[:space:]]*update,[[:space:]]*delete[[:space:]]+on[[:space:]]+public\.bookings[[:space:]]+from[[:space:]]+authenticated' "$BOOKING_MONEY_GUARD" \
  || fail 'booking client writes must be revoked'
# A PUBLIC grant would survive the anon/authenticated revoke (roles inherit it).
grep -Eiq 'revoke[[:space:]]+insert,[[:space:]]*update,[[:space:]]*delete[[:space:]]+on[[:space:]]+public\.bookings[[:space:]]+from[[:space:]]+public' "$BOOKING_MONEY_GUARD" \
  || fail 'PUBLIC booking writes must be revoked as well'

# Partial refunds must settle against the approved amount, never the full intent.
grep -F 'p_payload_amount_paise <> v_booking.refund_paise' "$PARTIAL_REFUND" >/dev/null \
  || fail 'partial refund settlement must compare the approved refund amount'

node supabase/tests/migration_manifest.mjs >/dev/null

printf 'PASS: pending migrations — all %s files sha256, transaction checks, NOLOGIN role safety, grant/revoke boundaries, search-path conformance, booking money guard, stay property binding, manifest.\n' "${#PENDING_FILES[@]}"
printf 'Hosted apply remains unauthorized.\n'
