# BookOurSpace Phase 6 — Service-Role Exposure Reconciliation

## Finding

**No concrete service-role JWT value exposure is confirmed by the reviewed evidence.** Existing P0 service-role reports explicitly classify the issue as a source/deployed-configuration verification gap, not a reproducible browser leak. A separate historical database-credential exposure/rotation incident is documented; it must not be conflated with a confirmed service-role JWT exposure.

## Confirmed versus suspected

**Confirmed:** server code reads `SUPABASE_SECRET_KEY` or legacy `SUPABASE_SERVICE_ROLE_KEY`; Cloud Run templates inject `SUPABASE_SECRET_KEY` from Secret Manager; browser guards reject service-role-shaped keys; local builds/tests found no credential material in client output; no source or report printed a secret value.

**Suspected/unverified:** a service-role JWT may have existed in an external log, CI/CD secret, deployed revision, Edge Function, Flutter environment, terminal, or historical file. These locations were not available for value inspection and must remain uninspected by value.

## Original event status

The reviewed evidence does not establish a timestamp, value, channel or recipient for a service-role JWT exposure. The actionable incident is therefore **UNVERIFIED EXPOSURE / OPEN RISK**, not “confirmed leaked JWT.” The correct response remains consumer inventory and owner-approved rotation if external evidence confirms exposure.

## Required closure evidence

Owner must identify the affected secret name/version, exposure channel, first/last possible use, all consumers, replacement readiness and old-version invalidation evidence. Do not retrieve or display the JWT.

Classification: **CONDITIONALLY VERIFIED locally; BLOCKED for hosted closure**.

