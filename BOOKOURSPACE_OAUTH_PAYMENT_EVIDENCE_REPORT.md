# BookOurSpace OAuth and Payment Evidence Report

Date: 2026-12-01

## OAuth

**VERIFIED:** source and test coverage fail closed when OAuth configuration is missing or invalid. Browser tests cover redirect construction, guest boundaries and callback handling using local interception/synthetic configuration.

**BLOCKED:** no real Google OAuth session was created. Repository templates contain placeholder client values; no approved client secret, provider-console callback allowlist, production origin, authorized QA account or hosted Auth verification was available. No hosted Auth setting was changed.

Owner/provider verification must confirm the exact HTTPS origin, Supabase Auth callback URL, Google authorized redirect URI, allowed origins, provider enabled state and a non-production test account. Secrets must remain in the provider/deployment secret store.

## Payments

**VERIFIED:** local tests cover signature validation, replay/idempotency rejection, fail-closed behavior without Razorpay configuration, order/payment state transitions, refund authorization and offline-payment safeguards.

**BLOCKED:** no Razorpay sandbox/live keys, webhook secret, provider dashboard evidence, webhook delivery evidence, real transaction or refund was available or attempted. Production configuration keeps sandbox/live payment capabilities disabled until approved.

Required owner evidence: sandbox account, key/webhook secret names (not values), registered webhook URL, signing algorithm, replay/idempotency policy, test transaction and refund evidence, reconciliation owner and rollback procedure.

**Status:** OAuth **BLOCKED**; payment implementation **CONDITIONALLY VERIFIED**, provider integration **BLOCKED**.

