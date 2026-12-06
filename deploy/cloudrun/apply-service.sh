#!/usr/bin/env bash
set -euo pipefail
# Cloud Run apply wrapper. Default: validate only. Never deploys unless the
# owner sets BOS_CLOUDRUN_APPLY_APPROVED to the exact GCP project id.

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

fail() { printf 'BLOCKED: %s\n' "$1" >&2; exit 2; }

APPROVED="${BOS_CLOUDRUN_APPLY_APPROVED:-}"
GCP_PROJECT="${GCP_PROJECT:-${GOOGLE_CLOUD_PROJECT:-}}"

# The owner-approval gate is evaluated before any other step so that an
# unapproved invocation always reports the authorization verdict, never a
# tooling or dependency error. Failures past this point stay fail-closed.
if [[ -z "$APPROVED" ]]; then
  fail 'Apply not authorized. Set BOS_CLOUDRUN_APPLY_APPROVED=<gcp-project> after owner yes. Substitutions validated only.'
fi
[[ -n "$GCP_PROJECT" ]] || fail 'GCP_PROJECT is unset.'
[[ "$APPROVED" == "$GCP_PROJECT" ]] || fail 'BOS_CLOUDRUN_APPLY_APPROVED does not match GCP_PROJECT.'

if ! bash "$ROOT/deploy/cloudrun/validate-apply-substitutions.sh"; then
  fail 'Cloud Run substitutions were rejected by validate-apply-substitutions.sh.'
fi
if ! python3 "$ROOT/deploy/cloudrun/verify-deployment-config.py" >/dev/null; then
  fail 'Cloud Run deployment config verification failed. Run deploy/cloudrun/verify-deployment-config.sh and resolve its findings (including any missing python dependencies) before applying.'
fi

fail 'Deploy step is present but still withheld: this wrapper stops before gcloud run services replace. Obtain a separate owner yes that names this wrapper and the GCP project, then extend the script.'
