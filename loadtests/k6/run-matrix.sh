#!/usr/bin/env bash
# Repeatable k6 matrix (100/500/1000/5000 VUs) against a disposable local server.
# Usage: BASE_URL=http://127.0.0.1:50200 DURATION=15s bash loadtests/k6/run-matrix.sh
set -euo pipefail
BASE_URL="${BASE_URL:-http://127.0.0.1:50200}"
DURATION="${DURATION:-15s}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OUT_DIR="${RESULTS_DIR:-$SCRIPT_DIR/results}"
mkdir -p "$OUT_DIR"
for VUS in 100 500 1000 5000; do
  echo "=== k6 VUS=$VUS DURATION=$DURATION ==="
  VUS="$VUS" DURATION="$DURATION" BASE_URL="$BASE_URL" \
    k6 run --quiet --summary-export "$OUT_DIR/summary-${VUS}.json" "$SCRIPT_DIR/browse.js"
done
echo "Summaries written to $OUT_DIR"
