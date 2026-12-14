# BookOurSpace — Production Enablement: Owner Actions (2026-12-14)

This file records what was **actually changed/verified** in this workstation and the
exact actions only the owner/infrastructure administrator can complete. It is not an
approval, and no production deployment, hosted migration, credential change or real
payment was performed.

## Completed in this workstation

| Item | Evidence |
|---|---|
| GitHub release protection | `android-release` environment now requires reviewer `Naren-SDET-QA`, `prevent_self_review=true`, `can_admins_bypass=false`, 5-minute wait; release readiness checker **15 passed / 0 blocked** |
| Production E2E host guard | Removed canonical production project `obkfgxjzlscungkhbyvq` from the development-host refusal list; production smoke remains owner-gated |
| Migration order reconciliation | Login-branding migration renamed `20261216000300_login_branding_config.sql` (after AI retimestamp slots 000000/000100/000200); review draft at `docs/release/approvals/R-6-LOGIN-BRANDING-MIGRATION-REVIEW-DRAFT.md` |
| Supabase identity reachability | `GET https://obkfgxjzlscungkhbyvq.supabase.co/auth/v1/health` → **200** with the browser publishable key; project ref matches canonical production evidence and `supabase/.temp/project-ref` |
| Payment sandbox auth | Razorpay **TEST** key read-only `GET /v1/orders?count=1` → **200**; no order/payment/refund created |
| Pending migration safety | 13-file pending validator hash/transaction/security checks pass |
| Gitleaks triage | Two synthetic checksum fixtures reviewed and allowlisted; re-scan 0 leaks |

## Still blocked — exact owner actions

### 1. Production API origin and web deployment
- The public host `bookourspace.com` returns **404** for `/health/live` and `/api/health`; it serves the static SPA only.
- `VITE_NATIVE_API_ORIGIN` / `VITE_WEB_API_ORIGIN` are absent; there is no API deploy workflow (only Android release).
- **Action:** choose/confirm the Express hosting target and HTTPS origin, deploy the approved revision, set `VITE_NATIVE_API_ORIGIN` and `VITE_WEB_API_ORIGIN`, then run the Phase 68 smoke/rollback runbook. No deploy was performed without that target.

### 2. Production Supabase server identity
- Project ref `obkfgxjzlscungkhbyvq` is the documented production project and is reachable; `.env`/`.env.local` point the browser client at it.
- `SUPABASE_SECRET_KEY` (server-only) is absent on this workstation; the canonical owner identity confirmation in the approval register remains open.
- **Action:** provide the server-only secret through the deployment secret store, have the owner sign the production identity/ownership record, and confirm Google OAuth production credentials.

### 3. Migration package approval/application
- Four pending migrations remain: three AI files requiring retimestamp + login branding at `20261216000300`.
- Login-branding approval gate currently **REFUSED** because the file is in `docs/ai/pending-migrations`, not the approved `supabase/migrations` pending set/approval record.
- **Action:** promote/retimestamp the four files, update `supabase/MIGRATION_MANIFEST.json` and the reviewed pending set, sign one approval per file with change ticket/window/scope, apply in an approved DB-owner session with a verified recovery point, then run postflight. The draft contains hashes/order.

### 4. GitHub reviewer availability
- Protection is now enforced, but the repository has only one collaborator (`Naren-SDET-QA`). With required reviewer + self-review prevention, an owner-triggered deployment cannot be approved.
- **Action:** add a second authorized GitHub reviewer/collaborator (or approved team) before attempting a release. Without it the protected release workflow will remain unapprovable.

### 5. Live payments, refunds, webhooks, settlements
- Razorpay TEST credentials authenticate read-only. `RAZORPAY_WEBHOOK_SECRET`, `NPCI_LIVE_WEBHOOK_SECRET` and `PSP_REFUND_API_URL` are absent; no hosted webhook endpoint is live; no paid test transaction, refund, commission or settlement reconciliation was executed.
- **Action:** configure the webhook endpoint/secret, obtain finance approval for one sandbox test transaction + refund, verify signed/replayed/duplicate callbacks, and reconcile commissions/settlements with the provider. Do not create uncontrolled charges.

### 6. Notification providers
- Email provider is unset (`BOS_TRANSACTIONAL_EMAIL_PROVIDER`, SMTP/Resend absent). SMS provider absent. Push provider absent.
- Meta WhatsApp credentials are present, but `GET /{phone-number-id}` returned **401**, so the token/phone access is invalid or expired.
- **Action:** configure an email provider, SMS provider and push provider; rotate the WhatsApp token and verify sender/templates; send to owner-approved test recipients only.

### 7. Physical devices and cross-browser
- Chromium emulated viewports pass; Firefox/WebKit engines are not installed (installation was rejected in this session), and no physical iPhone/iPad/Android devices are available.
- **Action:** approve Playwright Firefox/WebKit installation or provide devices/browser farm, then run the compatibility matrix and Play internal-track smoke on physical devices.

### 8. Backup, restore and rollback
- Existing Phase 68 evidence records daily physical backups, a logical restore rehearsal and a documented rollback runbook; this session did not have approved production DB access to repeat it.
- **Action:** take/confirm a fresh provider backup and recovery point, repeat the restore rehearsal against an isolated instance, record row/RLS comparisons, and confirm rollback ownership/window in the owner approval register. PITR is not enabled (R-5 accepted daily RPO up to 24h).

### 9. Privileged Admin/Super Admin production actions
- Local all-section navigation, Admin branding publish flow, role boundaries and super-admin console tests pass; live production privileged actions and audit-chain verification remain blocked until the API is hosted and production Admin accounts are approved.
- **Action:** after API deployment, execute the approved Admin/Super Admin action checklist against production with audit evidence; do not use local demo credentials against production.

## Current verdict

**NOT READY.** Production API origin, server Supabase secret, approved/applied migrations, a second protected reviewer, live payment/notification providers, physical/cross-browser testing, production restore rehearsal and live privileged-action evidence remain outstanding.
