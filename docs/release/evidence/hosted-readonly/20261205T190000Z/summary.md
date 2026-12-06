# Backlog reconciliation — read-only evidence (2026-12-05T19:00Z)

No hosted write, grant, policy, role change, PITR change, dump, restore or deployment was
performed. All hosted inspection used `BEGIN READ ONLY` Management API queries; domain/TLS
checks were live read-only network requests.

| File | Contents |
|---|---|
| `hosted-migration-ledger.json` | Hosted ledger rows (85 incl. baseline) |
| `migration-parity.txt` | Local manifest (92, verified) vs hosted ledger; 8 pending; 0 unexpected hosted rows |
| `hosted-surface-authorization.txt` | RLS 92/92, 175 policies, 8 no-policy tables; storage 3/2/8; RPC 215/144/0; Edge Functions 0; Auth settings metadata |
| `domain-tls.txt` | DNS A/AAAA/NS, TLS cert subject/issuer/validity, HTTPS/HTTP headers for apex + www |
| `domain-headers.txt` | Security-header check and served page markers |
| `provider-config-inventory.txt` | Provider key presence/mode (no values), hosted Auth settings |
| `p2-validation.txt` | Focused local P2 test batches + session-revocation harness result |

## Key results

- 8 local migrations pending (authoritative; older 5/12 counts are stale); manifest 92 verified.
- RLS full coverage (92/92), 175 policies, 8 intentional no-policy tables; 0 Edge Functions.
- Auth: Google enabled (provider-managed credentials), email/phone disabled, no SMTP, Twilio
  selected without credentials, `password_hibp_enabled=false`.
- Domain: Cloudflare-fronted, valid TLS (Google Trust WE1, 2026-10-09→2027-01-07), HTTPS 200;
  **HTTP 200 with no HTTPS redirect and no HSTS/CSP/X-Frame/X-Content-Type/Referrer-Policy
  headers observed**; no `api.` host; origin unverifiable through the proxy.
- Providers: Razorpay local test-mode, webhook secret unset; Maps key unset; push absent.
- Mobile: no Android keystore/key.properties; iOS no DEVELOPMENT_TEAM/provisioning.
- P2 local: 13/13, 15/15, 12/12 and two-instance revocation PASS; hosted E2E BLOCKED.

Canonical backlog: `docs/release/BOOKOURSPACE_PRIORITY_BACKLOG_20261205.md`. Verdict: NO-GO.
