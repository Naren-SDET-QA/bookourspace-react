# Phase 25 — Regression Report

## PASS

- Live application session issuance and `/api/auth/me` verification: Phase 24 evidence PASS.
- Missing/malformed/revoked session handling: Phase 24 evidence PASS.
- Conversation subject isolation: Phase 24 evidence PASS.
- Named-volume Storage upload/download and denial boundaries: Phase 24 evidence PASS.
- Auth/authorization/AI/payment safety focused suite: 40/40 passed.
- Full unit/integration suite: 936 total, 935 passed, 0 failed, 1 skipped.
- Local Supabase production-target rejection: PASS.
- React production build: PASS.
- Android release build: PASS.
- iOS simulator build validation: PASS.

The one skipped test is the documented PostgreSQL-only provider approval test without configured PostgreSQL in that test process.
