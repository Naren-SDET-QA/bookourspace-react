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
AI_EMBEDDINGS='supabase/migrations/20261216000000_ai_listing_embeddings.sql'
AI_MEMORY='supabase/migrations/20261216000100_ai_memory_escalation_ingestion.sql'
AI_DOCUMENTS='supabase/migrations/20261216000200_ai_knowledge_documents.sql'
LOGIN_BRANDING='supabase/migrations/20261216000300_login_branding_config.sql'
PUSH_TOKENS='supabase/migrations/20261216000400_push_device_tokens.sql'
SCALABILITY_INDEXES='supabase/migrations/20261216000600_scalability_indexes.sql'
# All reviewed pending files. The first six carry explicit BEGIN/COMMIT blocks;
# the 2026-12-05 and 2026-12-06 forward files are single idempotent statements.
PENDING_FILES=("$AI_EMBEDDINGS" "$AI_MEMORY" "$AI_DOCUMENTS" "$LOGIN_BRANDING" "$PUSH_TOKENS" "$SCALABILITY_INDEXES")
TRANSACTIONAL_FILES=("$AI_EMBEDDINGS" "$AI_MEMORY" "$AI_DOCUMENTS" "$LOGIN_BRANDING" "$SCALABILITY_INDEXES")
for file in "${PENDING_FILES[@]}"; do
  [[ -f "$file" ]] || fail "missing $file"
done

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
expect_sha "$AI_EMBEDDINGS" '0133c8efe9556fb8aaaee797425e1bb88ebad605203d93e8d65881385c9f9d3d'
expect_sha "$AI_MEMORY" '179e1cfae161f4a63491aa9bd0b93db0dadaaf91714be01a4c9fa863f209b40e'
expect_sha "$AI_DOCUMENTS" '2575c89f06e650d6b47785db94d9c357d6a97e5360385933c3ef055a9844ab69'
expect_sha "$LOGIN_BRANDING" '5f592420a1c862320de9dc31d89c1bb688ae7ff02f4747a8cc41ebc329b95cfe'
expect_sha "$PUSH_TOKENS" '57458bfa5a99035a967c244e864718a6ac30d2df27dea1de101ebf232d8a143e'
expect_sha "$SCALABILITY_INDEXES" '9f569f578b49586eccc52449780edddee78bfd2e070e9fdf8b419e8e99569c78'
# Push-token migration intentionally has no BEGIN/COMMIT; execute with --single-transaction.
if grep -Eiq '^[[:space:]]*(begin|commit)[[:space:]]*;' "$PUSH_TOKENS"; then
  fail 'push-token migration must not contain BEGIN/COMMIT; execute with --single-transaction'
fi
grep -F 'push_device_tokens_select_own' "$PUSH_TOKENS" >/dev/null || fail 'push-token RLS policy missing'
grep -F 'touch_push_device_token' "$PUSH_TOKENS" >/dev/null || fail 'push-token function missing'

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
