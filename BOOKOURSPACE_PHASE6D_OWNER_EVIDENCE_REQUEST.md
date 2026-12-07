# BookOurSpace Phase 6D — Owner Evidence Request

This request authorizes evidence collection only, not credential use or change.

## Supabase/project owner

- [ ] Confirm project ref `obkfgxjzlscungkhbyvq` and environment.
- [ ] Identify candidate secret name(s), version identifiers and non-secret lifecycle status.
- [ ] State whether provider metadata can establish active/disabled/revoked/last-use status.
- [ ] Inventory Edge Function names and secret-name references.
- [ ] If unavailable, obtain a Support statement documenting the limitation.

## DevOps/GCP owner

- [ ] Identify GCP project, Cloud Run service and region.
- [ ] List revisions, traffic, image digests and deployment timestamps.
- [ ] Record environment variable names and Secret Manager references only.
- [ ] Record Secret Manager version state/timestamps and IAM member/role bindings without reading payloads.
- [ ] Record any runtime/log metadata indicating old-version use without exposing values.

## Repository/CI owner

- [ ] List GitHub Actions environments, secret names and workflow consumers.
- [ ] Review workflow run metadata/logs for accidental secret output; redact or report only event/location.
- [ ] Confirm no service-role value is a build argument or `VITE_*` variable.

## Mobile/external owners

- [ ] Confirm Flutter/native CI variable names and whether any server credential is consumed.
- [ ] Inventory backup, operator, vendor and external backend consumers by secret name/owner.
- [ ] Mark each consumer `confirmed`, `not present`, or `unknown`; do not infer from absence of repository files.

## Completion criteria

The checklist is complete only when every surface has an owner, read-only source, timestamped evidence, secret-name/version metadata or an explicit “unavailable” result, and no payload was viewed. Until then, exact credential identity, active status and rotation readiness remain **BLOCKED**.

Owner approvals: Security ______  Supabase ______  DevOps ______  CI ______  Mobile ______  Date ______

