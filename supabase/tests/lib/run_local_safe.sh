#!/usr/bin/env bash
set -euo pipefail
export LC_ALL=C LANG=C
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
# shellcheck disable=SC1091
source "$ROOT/supabase/tests/lib/local_safety.sh"
bos_local_safety_prepare
exec "$@"
