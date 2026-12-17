# BookOurSpace — Free-First Architecture Report

Date: 2026-12-14  
Repository: `/Users/aa/Downloads/bookourspace-react`  
Scope: repository-only architecture and cost audit. No credentials, production configuration, hosted database, deployment or migration was changed.

## Executive conclusion

BookOurSpace is already close to a cost-minimal architecture. The strongest savings are achieved by retaining Supabase as the shared Auth/Postgres/Storage/Realtime platform, keeping Ollama local for development and controlled self-hosted RAG, using Leaflet with OpenStreetMap-compatible sources, using FCM/APNs for native push, and using GitHub Actions for public-repository CI.

There is no safe universal “free replacement” for production database durability, transactional email deliverability, SMS/WhatsApp, payment processing, domain registration, physical Apple distribution, or hosted API compute. Replacing those with public demo endpoints or unmaintained free tiers would reduce reliability and security rather than reduce total cost.

## Current architecture evidence

| Capability | Existing implementation | Cost posture |
|---|---|---|
| Browser/native UI | React 19, Vite, Capacitor 8, open-source npm dependencies | Software licenses generally permissive; CI/build compute still has a cost envelope |
| Auth and data | Supabase JS, PostgreSQL, Auth, RLS, Storage, Realtime; server-side `pg` repository | Free tier possible for development; production durability/anti-pausing/backups generally needs paid Supabase or equivalent |
| AI/RAG | Ollama/local providers, PostgreSQL repositories, bounded retrieval and guardrails | No per-request model API cost locally; requires owned compute and operational monitoring |
| Maps | Leaflet and OpenStreetMap-oriented map flow; no Google Maps dependency for core mapping | Library is open source; OSM public tiles are best-effort and policy-limited, not a production SLA |
| Payments | Razorpay server-authoritative order/webhook/refund/idempotency flows | Sandbox has no payment cost; live transactions incur provider processing fees and merchant obligations |
| Email | Nodemailer plus provider abstraction; Resend/SMTP configuration names exist | No-cost only while a provider’s free quota and sender requirements hold |
| Push | Capacitor Push Notifications; FCM/APNs backend contract pending provider deployment | FCM messaging is no-cost; Apple developer/distribution and operational costs remain |
| CI/CD | GitHub workflow/release gates and local native builds | Public-repository GitHub-hosted Actions are free; private usage is quota-limited |
| Hosting | Repository does not establish an approved production API host | A free static host can serve the built web shell, but the Express API/Postgres path still needs compute and TLS |

## Service-by-service alternatives

### 1. Database, Auth, Storage, Realtime and Edge Functions

**Existing:** Supabase shared architecture with server-authoritative authorization, RLS, Storage policies, migrations, Realtime and pending Edge Functions.

**Free-first alternative:** Keep one Supabase project for development or small production workload; use the existing local PostgreSQL harness for CI and recovery rehearsals. Do not create multiple projects merely to obtain more free quota.

**Cost and limits:** Supabase Free is $0 and currently includes 500 MB database size, 1 GB file storage, 5 GB egress, 5 GB cached egress, 50,000 MAU and project pausing after one week of inactivity. Supabase Pro is listed from $25/month and includes 8 GB database size, 100 GB file storage, 250 GB uncached/cached egress and seven-day daily backups. [Supabase pricing](https://supabase.com/pricing), [egress quotas](https://supabase.com/kb/faqs/platform/egress-cost).

**Security implications:** Keep service-role keys server-side; preserve RLS, `search_path` hardening, least-privilege grants and migration approval gates. Do not replace Supabase Auth with ad-hoc JWTs or replace hosted backups with local dumps alone.

**Production suitability:** Free is suitable for development, pilots and low-risk workloads if pausing and backup limitations are accepted. Pro is the minimum credible production posture for this application’s database/storage/recovery requirements; it is not free forever.

**Migration effort:** None if retained. Moving to self-hosted PostgreSQL/Supabase would be high effort and would transfer patching, backups, TLS, Auth, Storage and Realtime operations to the owner.

**Fallback:** Local PostgreSQL is a test/recovery fallback only. It must never become a silent production fallback.

### 2. AI and RAG

**Existing:** Ollama/local model path plus PostgreSQL-backed RAG, bounded retrieval, prompt-injection guardrails and safe provider-unavailable behavior.

**Free-first alternative:** Keep Ollama for development, QA and low-volume controlled deployments. Prefer smaller quantized open models where quality permits; keep the current provider abstraction for an explicitly approved hosted model fallback.

**Cost and limits:** No API per-token cost when running on owner hardware; hardware electricity, GPU/CPU capacity, model storage and operations are real costs. Hosted inference is usage-priced or free-tier limited and must not be assumed free forever.

**Security implications:** Keep retrieval authorization, tenant scoping, PII minimization, prompt-injection defenses and bounded tool budgets. Never send private booking/profile data to a free public inference endpoint.

**Production suitability:** Suitable for internal tools and low-volume workloads with measured latency and capacity. Not suitable as an unmonitored public SLA without load testing, model pinning and a recovery plan.

**Migration effort:** None for the current local path. Adding a hosted fallback is moderate effort because provider credentials, privacy review, timeout handling and cost ceilings are required.

**Fallback:** Deterministic safe answers and ordinary application search when Ollama is unavailable; existing code already follows this fail-closed pattern.

### 3. Mapping, geocoding and routing

**Existing:** Leaflet and OpenStreetMap-oriented mapping, browser/device GPS and server-side location directory. The repository does not require Google Maps for core map display.

**Free-first alternative:** Keep Leaflet. Use owned/imported location data and cached, rate-limited geocoding only where legally and operationally permitted. Consider self-hosted or contracted OSM-derived tiles/geocoding when traffic grows.

**Cost and limits:** OpenStreetMap data is free under ODbL, but the public `tile.openstreetmap.org` servers are donation-funded, best-effort, have no SLA and may block harmful/heavy use. Public Nominatim has its own usage policy and is not a production bulk-geocoder. [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/), [Nominatim policy](https://operations.osmfoundation.org/policies/nominatim/).

**Security implications:** Do not expose uncontrolled user queries directly to public geocoders; apply server-side rate limiting, caching, attribution and input bounds. Do not scrape or mirror services against their terms.

**Production suitability:** Leaflet is production-suitable as a library. Public OSM tiles/Nominatim are suitable only for low-volume compliant use with a fallback and monitoring, not as an assumed unlimited commercial backend.

**Migration effort:** None for Leaflet. Replacing public endpoints with a managed OSM-derived provider or self-hosted tile/geocoder is moderate to high effort and introduces infrastructure cost.

**Fallback:** Existing location directory, manual place selection and bounded “location unavailable” UX. Do not fall back to Google Maps paid APIs automatically.

### 4. Native push notifications

**Existing:** Capacitor Push Notifications lifecycle, token registration contract, Supabase-oriented server functions and RLS design.

**Free-first alternative:** Use FCM for Android and APNs for iOS, with credentials only in the server/provider layer. Firebase states that Cloud Messaging has no cost. [FCM product/pricing](https://firebase.google.com/products/cloud-messaging?hl=en).

**Cost and limits:** FCM message transport is no-cost, but Firebase project administration, provider quotas, Android release configuration and operational engineering remain. APNs transport has no per-message fee, but Apple Developer membership, signing and App Store distribution are not free.

**Security implications:** Never expose FCM/APNs credentials; hash/deduplicate tokens, bind them to the authenticated account, remove on logout/account switch, invalidate failed tokens and authorize senders. The repository’s pending token migration and Edge Function contracts should remain server-only until approved.

**Production suitability:** Suitable and preferred for native push. Delivery is not guaranteed; notifications need retry policy, invalid-token cleanup, preference enforcement and physical-device evidence.

**Migration effort:** Low to moderate because the Capacitor lifecycle is already present; provider configuration and approved backend deployment remain.

**Fallback:** In-app notification center, email where configured, and no-op fail-closed behavior. Never claim delivery when providers are unconfigured.

### 5. Authentication

**Existing:** Supabase Auth/Google identity verification contracts, server-authoritative sessions and local-only test auth gates.

**Free-first alternative:** Keep Supabase Auth. For low-scale use, its free MAU allowance may be sufficient; do not replace it with custom password storage or a free social-auth proxy.

**Cost and limits:** Supabase Free currently includes 50,000 MAU; hosted project pausing and email/provider quotas still apply. Google OAuth has no per-login application charge in this architecture, but Google Cloud project policies and quota still apply.

**Security implications:** Preserve verified provider identity, callback allowlists, session revocation, role rechecks and account-linking rules. Free auth is not a reason to weaken MFA, rate limits or abuse controls.

**Production suitability:** Suitable if hosted settings, identity, recovery and abuse controls are verified. Production recovery and support requirements may justify paid Supabase.

**Migration effort:** None if retained.

**Fallback:** Local auth only for explicitly opted-in development/test; never as a production fallback.

### 6. Email

**Existing:** Nodemailer and transactional-email provider abstraction; provider preflight currently reports email configured locally while live provider evidence remains separate.

**Free-first alternative:** Use a provider with a documented free-forever quota, such as Resend’s free plan if its current terms and sender verification meet requirements, or owner-operated SMTP for internal/non-critical mail.

**Cost and limits:** Resend advertises a free-forever plan, but quota, daily caps, retention and anti-abuse requirements must be checked at onboarding; do not treat the free plan as an SLA. [Resend pricing](https://resend.com/pricing).

**Security implications:** SPF, DKIM, DMARC, bounce handling, unsubscribe requirements and suppression lists remain mandatory. Never put SMTP/API credentials in the browser or logs.

**Production suitability:** Free provider tier is suitable for low-volume transactional email after domain verification and deliverability testing. It is not a substitute for a paid deliverability/SLA plan at scale.

**Migration effort:** Low because the provider abstraction already exists.

**Fallback:** In-app status and admin-visible delivery failures; do not silently claim that an email was sent.

### 7. SMS and WhatsApp

**Existing:** Provider configuration names and fail-closed routes; no verified production SMS/WhatsApp provider is established.

**Free-first alternative:** There is no credible free-forever production SMS/WhatsApp delivery option. Use email, push and in-app notifications for free-first operation; retain SMS/WhatsApp as an optional paid channel.

**Cost and limits:** Real SMS/WhatsApp traffic is normally metered and may require sender/template/business verification. Free trials are not production capacity.

**Security implications:** OTP abuse prevention, consent, template policy, phone-number privacy and delivery failure handling are mandatory.

**Production suitability:** Paid provider required for reliable customer OTP or transactional delivery.

**Migration effort:** Low to moderate per provider, but operational/compliance work is non-trivial.

**Fallback:** Push/email/in-app; keep login usable through the approved Auth provider rather than inventing local OTP in production.

### 8. Static web hosting, API hosting and TLS

**Existing:** Vite static build plus Express API; repository does not prove an approved production API host.

**Free-first alternative:** A free static host/CDN such as Cloudflare Pages can serve the built web shell and `.well-known` association files. Cloudflare Workers Free can be considered for small stateless edge endpoints, but it is not a drop-in replacement for this Express/PostgreSQL server without an explicit architecture decision.

**Cost and limits:** Cloudflare publishes Workers Free limits; request/body/CPU constraints apply. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/). GitHub Pages/Cloudflare Pages do not provide the application’s stateful API, database, payment webhooks or server secrets.

**Security implications:** Keep API secrets and payment webhooks on a trusted server; configure exact origins, CSP, TLS, request limits and observability. Do not move Supabase service keys into edge/browser code.

**Production suitability:** Static hosting is suitable for the web bundle and association files. Stateful API hosting requires a provider with durable process/network behavior, TLS, logs, health checks and an owner-approved deployment model. Cloudflare’s free edge limits must be proven with load tests before adoption.

**Migration effort:** Static deployment is low; moving Express APIs to Workers is high and risks incompatibilities with Node `pg`, filesystem, native modules and long-lived processes.

**Fallback:** Retain the existing Express deployment target once owner-approved; do not silently switch hosting.

### 9. CI/CD and release automation

**Existing:** GitHub workflow/release protection, local Gradle/Xcode builds and fail-closed release checks.

**Free-first alternative:** Keep GitHub Actions. Public repositories receive free standard hosted-runner minutes; private repositories have plan quotas. [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions), [GitHub pricing](https://github.com/pricing).

**Cost and limits:** Public repositories’ standard GitHub-hosted Actions are free according to GitHub documentation; private usage is quota-limited and macOS runners are costlier. Apple signing still requires Apple’s paid developer program and protected secrets.

**Security implications:** Preserve environment protection, independent approval, no self-review, least-privilege tokens, secret masking, artifact retention limits and pinned third-party actions.

**Production suitability:** Suitable for CI. Deployment remains owner-approved and should not be made automatic merely because CI is free.

**Migration effort:** None if retained.

**Fallback:** Local scripts and disposable runners for development; no bypass of release gates.

### 10. Monitoring, logging and error tracking

**Existing:** Bounded server diagnostics, test reports, local logs and provider preflight; no verified production monitoring vendor.

**Free-first alternative:** Start with structured redacted logs, health endpoints, GitHub artifacts and host-native metrics. Add a free-tier error tracker only after reviewing data residency, retention and quota terms.

**Cost and limits:** Free monitoring tiers are usage-limited and generally have no production SLA. Supabase Free/Pro log retention and log drains have plan-specific constraints; Pro log drains are separately priced. [Supabase pricing](https://supabase.com/pricing).

**Security implications:** Never log tokens, payment payloads, OTPs, addresses or provider secrets. Redaction and retention limits are more important than vendor choice.

**Production suitability:** Structured logs plus uptime checks are the minimum. A free tracker is acceptable for low volume if it is configured for PII scrubbing and alert ownership.

**Migration effort:** Low for logs; moderate for a tracker.

**Fallback:** Health probes, bounded local logs and manual incident review.

### 11. Object storage and media delivery

**Existing:** Supabase Storage references, private/public bucket policy contracts, signed URLs, image validation and derivative handling.

**Free-first alternative:** Keep Supabase Storage and reduce egress with responsive derivatives, immutable cache headers for public assets, bounded image sizes and no private-data caching.

**Cost and limits:** Supabase Free includes 1 GB file storage and 5 GB cached/uncached egress; Pro includes 100 GB file storage and 250 GB each egress category. [Supabase pricing](https://supabase.com/pricing), [Storage pricing](https://supabase.com/docs/guides/storage/pricing).

**Security implications:** Keep private buckets private, use signed URLs with expiry, enforce owner/RLS predicates and quarantine uploads before publication.

**Production suitability:** Suitable within quota; Pro is more credible for user-generated media. A random free object store is not a safe replacement without durability, region, access-control and deletion evidence.

**Migration effort:** None if retained.

**Fallback:** Local test storage only; production must fail closed when Storage is unavailable.

### 12. HTTPS and domains

**Existing:** Production validators require canonical HTTPS origins; association links require HTTPS.

**Free-first alternative:** Use Let’s Encrypt for certificates and Cloudflare DNS/CDN free capabilities where the owner controls the domain.

**Cost and limits:** Let’s Encrypt certificates are free and automated; domain registration remains paid. [Let’s Encrypt FAQ](https://letsencrypt.org/docs/faq/).

**Security implications:** Automate renewal, use HSTS only after HTTPS is proven, protect DNS/API tokens and verify AASA/Asset Links without redirects.

**Production suitability:** Let’s Encrypt is production-suitable for TLS certificates. It is not domain hosting, API hosting or an uptime SLA.

**Migration effort:** Low if the approved host supports ACME.

**Fallback:** Host-managed certificates; never downgrade to HTTP.

## Costs that can genuinely be eliminated

1. Google Maps paid APIs for core map display: keep Leaflet and compliant OSM-derived sources, with rate-limit and fallback controls.
2. Per-token AI API charges during development/QA: keep Ollama/local RAG and bounded deterministic fallbacks.
3. Native push-message vendor fees: use FCM and APNs; Apple developer/distribution costs remain.
4. CI runner charges for public-repository standard GitHub Actions: retain GitHub Actions and avoid unnecessary macOS jobs.
5. TLS certificate fees: use Let’s Encrypt or host-managed free certificates.
6. Duplicate infrastructure: do not add GCP, a second database, a second Auth system or a second map stack.

## Costs that cannot safely be eliminated

1. Domain registration and DNS ownership.
2. Production database durability, backups/PITR, support and non-pausing capacity once Supabase Free is insufficient.
3. Payment-processor transaction fees and merchant compliance.
4. Reliable SMS/WhatsApp delivery and sender verification.
5. Apple Developer membership, signing and store distribution.
6. Production API compute, egress and operational on-call capacity.
7. High-volume email deliverability, dedicated sending reputation and SLA support.
8. OSM tile/geocoding capacity when public endpoints no longer satisfy usage policy or reliability needs.

## Prioritized implementation plan

### P0 — zero-cost safeguards

1. Keep Supabase, RLS, Storage policy, server authorization and migration gates unchanged.
2. Enforce image derivatives, cache headers, query bounds, Realtime rate limits and no private-data caching.
3. Keep FCM/APNs as the native push design; complete provider configuration only through protected secrets and physical-device evidence.
4. Keep Leaflet/OSM for low-volume compliant mapping; add explicit attribution, caching and provider-health telemetry.
5. Keep GitHub Actions gates; use Linux/public-repository runners where appropriate and avoid unneeded macOS jobs.
6. Use Let’s Encrypt/host-managed TLS and Cloudflare DNS/CDN only after the owner approves the host.

### P1 — measure before spending

1. Establish monthly budgets for Supabase database size, storage, cached/uncached egress, Realtime messages and Edge Function invocations.
2. Add redacted usage dashboards and alerts before enabling any paid provider.
3. Measure Ollama latency, concurrency and model quality on representative workloads; set a documented hosted fallback threshold.
4. Measure OSM tile/geocoder volume and stop relying on public endpoints before policy limits are approached.
5. Validate the email provider’s actual free quota, domain verification, bounce rate and deliverability before using it for mandatory flows.

### P2 — paid only when the gate is reached

1. Upgrade Supabase for backups, non-pausing behavior, storage/egress headroom and support when measured usage or recovery requirements demand it.
2. Add paid SMS/WhatsApp only if product requirements require those channels after push/email/in-app alternatives are measured.
3. Add paid/managed OSM-derived tiles or geocoding only when public service policy or reliability evidence requires it.
4. Add a hosted AI provider only when Ollama cannot meet measured latency/availability/quality requirements and privacy approval exists.

## Final recommendation

Do not replace working integrations to chase a nominal $0 price. The lowest-risk architecture is the current Supabase-centered system with local Ollama, Leaflet/OSM, FCM/APNs, GitHub Actions, Let’s Encrypt and carefully bounded free tiers. Treat “free forever” claims as provider-specific and quota-bound; production readiness still requires paid or owner-operated capacity for durability, payments, messaging, domains, Apple distribution and operational support.
