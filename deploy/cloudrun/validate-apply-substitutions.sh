#!/usr/bin/env bash
set -euo pipefail
# Refuses Cloud Run envsubst values that are empty, development, or leftover
# placeholders. Does not deploy. Does not invent a production project ref.

fail() { printf 'BLOCKED: %s\n' "$1" >&2; exit 2; }

SUPABASE_PROJECT_ID="${SUPABASE_PROJECT_ID:-}"
APP_URL="${APP_URL:-}"
SUPABASE_PUBLISHABLE_KEY="${SUPABASE_PUBLISHABLE_KEY:-}"

[[ -n "$SUPABASE_PROJECT_ID" ]] || fail 'SUPABASE_PROJECT_ID is required at apply time. Do not invent a ref.'
[[ -n "$APP_URL" ]] || fail 'APP_URL is required at apply time (https Cloud Run URL).'
[[ -n "$SUPABASE_PUBLISHABLE_KEY" ]] || fail 'SUPABASE_PUBLISHABLE_KEY is required at apply time.'

case "$SUPABASE_PROJECT_ID" in
  REPLACE_WITH_*|__PRODUCTION_*)
    fail 'SUPABASE_PROJECT_ID is a leftover placeholder. Supply the dedicated production ref at apply time.'
    ;;
esac

# The runtime guard owns the development deny list. Do not repeat those refs
# in this file (the deployment config audit forbids naming them under deploy/).
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
if grep -Eq "['\"]${SUPABASE_PROJECT_ID}['\"]" "$ROOT/src/server/supabaseProductionGuard.ts"; then
  fail 'SUPABASE_PROJECT_ID is declared as a development project in supabaseProductionGuard.ts.'
fi

[[ "$APP_URL" == https://* ]] || fail 'APP_URL must be https.'
case "$APP_URL" in
  *__CANONICAL_*|*REPLACE_WITH_*|*bootstrap.invalid*)
    fail 'APP_URL is still a placeholder.'
    ;;
esac

printf 'PASS: Cloud Run substitutions are present, HTTPS, and not a known development ref.\n'
printf 'Deploy remains unauthorized until BOS_CLOUDRUN_APPLY_APPROVED matches the GCP project.\n'
