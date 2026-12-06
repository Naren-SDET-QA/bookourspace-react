#!/usr/bin/env bash
# Shared guard for local-only development and test entry points.
# This file must not contact Supabase or inspect credential values.

set -u

bos_local_safety_fail() {
  printf 'FAIL local safety: %s\n' "$1" >&2
  return 1
}

bos_local_safety_is_loopback_url() {
  case "$1" in
    http://127.0.0.1:*|http://localhost:*|http://[::1]:*) return 0 ;;
    postgresql://*@127.0.0.1:*|postgresql://*@localhost:*|postgres://*@127.0.0.1:*|postgres://*@localhost:*) return 0 ;;
    *) return 1 ;;
  esac
}

bos_local_safety_reject_hosted_url() {
  local name="$1" value="${!1-}"
  [ -z "$value" ] && return 0
  bos_local_safety_is_loopback_url "$value" && return 0
  bos_local_safety_fail "$name must be a loopback URL for local execution"
}

bos_local_safety_prepare() {
  # A sourced .env.local or shell export must never supply a hosted database
  # connection to a local test. Clear all known database credential selectors.
  unset BOS_LISTINGS_DATABASE_URL BOS_HOSTED_DATABASE_URL BOS_MUMBAI_DATABASE_URL \
    BOS_DEV_DATABASE_URL BOS_BACKUP_DATABASE_URL DATABASE_URL SUPABASE_DB_URL \
    PGURL PGPASSWORD SUPABASE_ACCESS_TOKEN SUPABASE_SERVICE_ROLE_KEY \
    SUPABASE_SECRET_KEY SUPABASE_PROJECT_ID

  # Reject a hosted API URL rather than silently redirecting a test to local.
  bos_local_safety_reject_hosted_url VITE_SUPABASE_URL || return 1
  bos_local_safety_reject_hosted_url SUPABASE_URL || return 1

  export BOS_LOCAL_SAFETY_ACTIVE=1
  export BOS_DISABLE_ENV_FILE_LOADING=1
  export VITE_SUPABASE_URL=http://127.0.0.1:54321
  export SUPABASE_URL=http://127.0.0.1:54321
  export VITE_SUPABASE_PROJECT_ID=local
  export VITE_SUPABASE_DEVELOPMENT_PROJECT_ID=local
  export BOS_LISTINGS_DATABASE_URL=postgresql://postgres@127.0.0.1:54322/postgres?sslmode=disable
  return 0
}

bos_local_safety_assert_loopback_config() {
  bos_local_safety_reject_hosted_url VITE_SUPABASE_URL || return 1
  bos_local_safety_reject_hosted_url SUPABASE_URL || return 1
  bos_local_safety_reject_hosted_url BOS_LISTINGS_DATABASE_URL || return 1
  bos_local_safety_reject_hosted_url BOS_HOSTED_DATABASE_URL || return 1
  bos_local_safety_reject_hosted_url BOS_MUMBAI_DATABASE_URL || return 1
  bos_local_safety_reject_hosted_url BOS_DEV_DATABASE_URL || return 1
  bos_local_safety_reject_hosted_url BOS_BACKUP_DATABASE_URL || return 1
  bos_local_safety_reject_hosted_url DATABASE_URL || return 1
  return 0
}

