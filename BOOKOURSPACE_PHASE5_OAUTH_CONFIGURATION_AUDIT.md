# BookOurSpace Phase 5 — OAuth Configuration Audit

## Inventory

**VERIFIED:** the application delegates Google sign-in to Supabase Auth for the explicitly configured project and handles an `/auth/callback` application return path. Native code accepts only `com.bookourspace.app://auth/callback`. Configuration templates define publishable/project variables and server/client Google variable names; secret values were not read or printed.

**PROVIDER EVIDENCE MISSING:** no live Google client configuration, enabled-provider record, authorized redirect URI, Supabase callback setting, allowed-origin setting, production APP_URL or approved QA identity was available.

## URL/configuration boundaries

- Local callback is documented as `http://localhost:5173/auth/callback`.
- Production requires an owner-approved HTTPS origin and matching `/auth/callback`.
- The Supabase Google callback template is `https://<project-ref>.supabase.co/auth/v1/callback`.
- Native callback is `com.bookourspace.app://auth/callback`.
- The shared project ref is present in development/test templates; it must not be assumed to be a production identity.

## Other providers

No other OAuth provider was confirmed in the inspected configuration. A provider inventory must still be completed in the Supabase/Google consoles by the owner without exporting secrets.

## Classification

Application configuration handling: **CONDITIONALLY VERIFIED**. Provider configuration and production callback readiness: **BLOCKED / OWNER APPROVAL REQUIRED**.

