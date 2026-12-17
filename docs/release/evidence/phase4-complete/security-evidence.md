# BookOurSpace — local security gates (phase4-complete)

captured_utc=2026-12-15T08:49:56Z  
capture_end_utc=2026-12-15T08:49:59Z  
cwd=/Users/aa/Downloads/bookourspace-react  
git_head=94e0cf63ff6071b0b275577e09b0a2004d128f8b  

This run re-executed local deployability gates only. No commit, push, hosted write, secret rotation, RLS change, Edge route expansion, `handler.ts` edit, or database connection was performed. `cli_login_postgres` remains owner-blocked and was not connected.

## Verdict

**PASS (local).** All requested gates exited 0. `functions/api/[[path]].ts` fails closed without an HTTPS origin and strips `set-cookie`. No safe local frontend/config defect was found; no code was changed.

Hosted production enablement (Pages `BOOKOURSPACE_API_ORIGIN`, owner incident closure for `cli_login_postgres`) remains out of this local evidence pack.

---

## 1. Tracked credential-bearing path guard

Command:

```bash
bash scripts/prevent-credential-commit.sh --tracked
```

Exact result:

```
PASS no plaintext database URI, password value or URL-embedded password in: .env, .env.local
```

prevent_credential_commit_exit=0

Notes (behavior of the script, not extra scanning):

- `--tracked` blocks credential-bearing **paths** via `git ls-files`. No `BLOCKED credential-bearing path:` line was printed.
- Staged secret-like-content scan inspects `git diff --cached` only. No `BLOCKED staged secret-like content:` line was printed.
- Env-file check is delegated to `supabase/tests/check_env_secrets.sh` (prints key names/line numbers only; never values). Exit 0 is clean.

---

## 2. Client bundle secret scan

`dist/` was present; the scan was executed (not BLOCKED-until-build).

Command:

```bash
node scripts/check-client-bundle-secrets.mjs
```

Exact result:

```
PASS: scanned 228 browser artifact(s); no privileged credential pattern found
```

check_client_bundle_secrets_exit=0

The scanner reports paths only on failure. No privileged pattern (`sb_secret_…`, service-role/secret key assignment, public `SECRET`/`PASSWORD`/`HMAC` Vite keys, password-bearing `postgres://` URI) was found in `dist` `js|mjs|cjs|map|html` artifacts.

---

## 3. Local security test suite

Command:

```bash
npx tsx --test tests/edge-boundary-contract.test.mjs tests/authentication-security.test.mjs tests/authorization-negative-gaps.test.mjs tests/media-storage-guard.test.mjs tests/cloudflare-pages-contract.test.mjs tests/production-fail-closed.test.mjs
```

Exact result:

```
✔ forged email and Google claims cannot create a server session (790.107ms)
✔ local-dev session is unavailable unless explicitly opted in (7.473708ms)
✔ legacy body-only customer, provider, and admin session issuance is disabled (10.217333ms)
✔ role and account-status mutations fail closed when current Supabase authority is unavailable (4.663125ms)
✔ session tokens require a finite future expiration and reject malformed or forged signatures (8.284458ms)
✔ notification access ignores caller role and user filters and requires a signed session (5.688834ms)
✔ callback query identity fields cannot authenticate or assign roles (1.661916ms)
✔ Google OAuth is unavailable rather than falling back when Supabase is not configured (1.269166ms)
✔ server identity verifier accepts only an Auth-verified Google identity (1.168416ms)
✔ verified Supabase identity links legacy profiles once and rejects takeover (0.097125ms)
✔ identity verifier fails closed on missing config, invalid tokens, and non-HTTPS hosted URLs (0.074541ms)
✔ Super Admin scope and role changes are decided by authenticated Supabase RPCs (0.554292ms)
✔ Admin profile listing uses the verified matching Google identity and current database role (0.376584ms)
✔ direct customer profile role mutation is denied by the local profile contract (0.655333ms)
✔ customer cannot escalate to owner or admin through the React session path (0.35925ms)
✔ unauthorized account status changes require the protected admin function (0.07525ms)
✔ owner access is bound to the selected business and resource owner (0.214583ms)
✔ active-session role revocation is rechecked from the profile before privileged work (0.2065ms)
✔ service-role boundaries require an already-authorized actor and active profile (0.09ms)
✔ account deletion is subject-bound and does not accept a target user from the request (0.113084ms)
✔ billing records and cycle mutations require the current admin session (0.079917ms)
✔ Cloudflare Pages API boundary is fail-closed and not an open proxy (0.522166ms)
✔ Pages preserves SPA navigation and disables API/assets caching (0.088625ms)
✔ shared Edge boundary enforces proxy secret, exact CORS allowlist, trusted IP and DB rate limit (0.585208ms)
✔ all four independently exposed Edge Functions use the shared trusted boundary (0.155875ms)
✔ nested inline base64 media is found before App Builder or Live Edit records can be saved (0.517583ms)
[Supabase Configuration] Live Supabase is disabled. No project is selected implicitly.
✔ production Vite build pins local-dev and demo flags off (0.619875ms)
✔ production marketplace listings fail closed without PostgreSQL (28.523708ms)
✔ /api/health fails closed when PostgreSQL is not attached (873.853084ms)
✔ production Node refuses to listen without PostgreSQL or HTTPS APP_URL (1118.429166ms)
ℹ tests 30
ℹ suites 0
ℹ pass 30
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 2223.234167
```

security_tests_exit=0  
tests=30 pass=30 fail=0 skipped=0

Contract coverage that matches this evidence pack:

- `tests/cloudflare-pages-contract.test.mjs` asserts HTTPS origin, `API_ORIGIN_NOT_CONFIGURED`, and `responseHeaders.delete('set-cookie')`.
- `tests/edge-boundary-contract.test.mjs` asserts the shared Edge proxy secret / CORS / trusted IP / DB rate-limit boundary.
- `tests/production-fail-closed.test.mjs` asserts production Node and `/api/health` fail closed without PostgreSQL / HTTPS `APP_URL`.

---

## 4. Pages Functions API boundary (read-only)

File: `functions/api/[[path]].ts` (3680 bytes). Read only; not edited.

Fail-closed without HTTPS origin:

```23:31:functions/api/[[path]].ts
function resolveOrigin(value: unknown): URL | null {
  try {
    const url = new URL(String(value || '').trim());
    if (url.protocol !== 'https:' || url.pathname !== '/' || url.search || url.hash) return null;
    return url;
  } catch {
    return null;
  }
}
```

Unconfigured / non-HTTPS origin returns 503 (not an open proxy):

```44:48:functions/api/[[path]].ts
export const onRequest = async (context: any): Promise<Response> => {
  const origin = resolveOrigin(context.env?.BOOKOURSPACE_API_ORIGIN);
  if (!origin) return json(503, { ok: false, error: 'API_ORIGIN_NOT_CONFIGURED' });
  const edgePath = resolveEdgePath(context.env?.BOOKOURSPACE_EDGE_FUNCTION_PATH);
  if (edgePath === null) return json(503, { ok: false, error: 'EDGE_FUNCTION_PATH_INVALID' });
```

`set-cookie` is stripped on the proxied response:

```79:82:functions/api/[[path]].ts
    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.set('cache-control', 'no-store');
    responseHeaders.delete('set-cookie');
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
```

Read-only marker check:

```
https_origin_required=PASS
fail_closed_unconfigured=PASS
strips_set_cookie=PASS
no_service_role=PASS
```

The file does not contain `SUPABASE_SERVICE_ROLE`, `SUPABASE_SECRET_KEY`, or `BOS_SERVER_HMAC_SECRET`. Database / payment / HMAC secrets are not present in this Pages boundary.

---

## 5. `cli_login_postgres`

**NO_CONNECT.** `cli_login_postgres` remains owner-blocked. This run did not connect, `SET ROLE`, rotate, drop, or print credentials for that role.

---

## Local defect review

No failing gate and no missing fail-closed message in `functions/api/[[path]].ts`. No frontend or config file was modified. Backend `handler.ts` and migrations were not touched.

## Explicit non-actions

- Did not commit or push
- Did not rotate secrets or print secret values
- Did not edit `handler.ts`
- Did not disable RLS or expand Edge routes
- Did not modify `docs/release/BOOKOURSPACE_AUTONOMOUS_EXECUTION_TRACKER.md`
