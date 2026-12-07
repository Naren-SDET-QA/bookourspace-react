# BookOurSpace Phase 6C — Credential Status Evidence

## What is established

- Local reports establish no concrete service-role JWT value exposure.
- Local source intentionally uses server-only privileged credentials.
- Local browser/build checks found no service-role material in client output; no source maps were found in the inspected `dist` inventory.
- Cloud Run configuration is a template, not proof of a deployed revision or active secret version.

## What is not established

**BLOCKED:** provider-supported read-only metadata available to this session cannot establish whether the candidate server credential is active, expired, revoked, or referenced by a current revision. Supabase project metadata does not expose the JWT status, and no secret payload was retrieved. Cloud Run/Secret Manager/GitHub/Edge Function external metadata was inaccessible.

The affected credential therefore remains **UNKNOWN ACTIVE STATUS**, not confirmed active and not confirmed invalidated.

## Safe evidence request

Owner-authorized operators should collect only secret names, version identifiers, creation/disable/destroy timestamps, active revision references, IAM bindings and last-use metadata where the provider exposes it. Redact values, tokens, connection strings and headers. If last-use metadata is unavailable, record that limitation rather than infer inactivity.

## Classification

| Finding | Classification |
|---|---|
| Browser/client exposure | RESOLVED WITH LOCAL EVIDENCE; hosted artifact still needs confirmation |
| Candidate secret name | CONDITIONALLY VERIFIED (`SUPABASE_SECRET_KEY`; legacy alias possible) |
| Exact affected version | MISSING EVIDENCE |
| Current active status | BLOCKED |
| Old-credential invalidation | NOT PERFORMED / OWNER APPROVAL REQUIRED |

