# BookOurSpace Phase 11 Hosted Evidence Report

Date: 2026-12-01 (Asia/Kolkata)

## Executive summary

Read-only evidence confirms the Supabase project identity and current security-advisor findings, but does not close hosted production readiness. GCP deployment identity, secret versions/IAM, backups/PITR, provider OAuth/payment configuration, credential activity, and CLI-role cleanup remain unavailable or approval-gated.

## Baseline

- Branch: `feat/universal-gps-tracking`
- HEAD: `c2740d4c1f8a05c865973cf846a0020e29801818` (matches expected checkpoint `c2740d4`)
- Worktree: pre-existing extensive modified, untracked and ignored content; staged area empty; 316 untracked and 40 ignored entries were observed. Nothing was reset, cleaned, stashed, overwritten, committed or pushed.
- Tool versions: Node v26.7.0, npm 11.19.0, Git 2.53.0, Flutter 3.41.6, Google Cloud SDK 592.0.0.

## Current hosted evidence

- Supabase project `obkfgxjzlscungkhbyvq`, name `React`, region `ap-south-1`, status `ACTIVE_HEALTHY`, PostgreSQL `17.11.0.011`.
- Hosted Edge Function inventory returned zero functions.
- Hosted migration ledger ends at `20261127170000`; local worktree contains later migrations, including `20261129100000`, `20261130120000`, and the prepared `20261201000000`. Hosted parity is not established.
- Security advisor still reports 12 anonymous and 64 authenticated callable `SECURITY DEFINER` functions, five mutable search paths, disabled leaked-password protection, `pg_trgm` in `public`, and eight RLS-enabled tables without policies.
- Recent provider logs previously recorded failed role cleanup attempts and the successful `NOLOGIN` containment; no role change was executed in this phase.

## Missing evidence

Cloud Run revisions, authoritative GCP project, Secret Manager metadata/IAM, hosted CI bindings, backup/PITR/retention, OAuth provider state, Razorpay account/webhooks, credential active status/history, and permanent CLI-role cleanup procedure remain blocked.

## Verdict

Local testing readiness: VERIFIED by prior execution evidence.

Hosted readiness: BLOCKED BY EVIDENCE and OWNER APPROVAL.
