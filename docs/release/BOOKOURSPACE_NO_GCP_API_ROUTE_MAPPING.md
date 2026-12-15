# BookOurSpace — No-GCP API Route Mapping

Generated locally on 2026-12-14T16:42:50.189Z.
Unique Express API route registrations mapped: **287**.
Per-route implementation status is authoritative in `docs/release/evidence/no-gcp/edge-rpc-coverage.json`: after the 2026-12-15 bulk route-closure wave it reports **219** locally implemented and locally verified, **62** pending, **6** Movies V1 intentionally disabled and **0** hosted verified. The classification column below is the original safe-target mapping, not current implementation status.

This inventory is intentionally conservative. Express routes are not silently reimplemented in the browser. The Cloudflare Pages Function proxies `/api/*` only to an owner-approved HTTPS API origin; until that secret exists it returns a controlled 503.

| Method | Route | Source | Safe target classification |
|---|---|---|---|
| POST | `/api/account/close` | `src/server/accountClosureApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/admin/ads/:id/archive` | `src/server/advertisementApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/admin/ads/:id/audit` | `src/server/advertisementApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/admin/ads/:id/pause` | `src/server/advertisementApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/admin/ads/:id/publish` | `src/server/advertisementApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/admin/ads/:id/restore` | `src/server/advertisementApi.ts` | Server-authoritative Edge Function/RPC required |
| PATCH | `/api/admin/ads/:id` | `src/server/advertisementApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/admin/ads` | `src/server/advertisementApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/admin/ads` | `src/server/advertisementApi.ts` | Server-authoritative Edge Function/RPC required |
| PATCH | `/api/admin/businesses/:id/access` | `src/server/businessApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/admin/businesses` | `src/server/businessApi.ts` | Server-authoritative Edge Function/RPC required |
| PATCH | `/api/admin/classes/batches/:id/review` | `src/server/classEnrollmentApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/admin/classes/batches` | `src/server/classEnrollmentApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/admin/classes/enrollments` | `src/server/classEnrollmentApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/admin/login-branding/publish` | `src/server/loginBrandingApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/admin/login-branding/restore` | `src/server/loginBrandingApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/admin/login-branding/upload` | `src/server/loginBrandingApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/admin/login-branding` | `src/server/loginBrandingApi.ts` | Server-authoritative Edge Function/RPC required |
| PUT | `/api/admin/login-branding` | `src/server/loginBrandingApi.ts` | Server-authoritative Edge Function/RPC required |
| PUT | `/api/admin/modules/:moduleKey` | `src/server/platformSettingsApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/admin/modules` | `src/server/platformSettingsApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/admin/movies/records` | `server.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/admin/pg/audit` | `src/server/pgAdminApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/admin/pg/bookings/:id/adjust` | `src/server/pgPaymentsApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/admin/pg/bookings/:id/approve-refund` | `src/server/pgAdminApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/admin/pg/bookings/:id/waive-fee` | `src/server/pgAdminApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/admin/pg/bookings` | `src/server/pgAdminApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/admin/pg/claims/:id/decision` | `src/server/pgAdminApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/admin/pg/disputes/:id/resolve` | `src/server/pgAdminApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/admin/pg/disputes/:id/review` | `src/server/pgAdminApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/admin/policies` | `src/server/platformSettingsApi.ts` | Server-authoritative Edge Function/RPC required |
| PUT | `/api/admin/policies` | `src/server/platformSettingsApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/admin/provider-listing-owners` | `src/server/providerListingsApi.ts` | Server-authoritative Edge Function/RPC required |
| PATCH | `/api/admin/provider-registrations/:id/review` | `src/server/providerListingsApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/admin/provider-registrations` | `src/server/providerListingsApi.ts` | Server-authoritative Edge Function/RPC required |
| PATCH | `/api/admin/provider/listings/:id/review` | `src/server/providerListingsApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/admin/provider/listings` | `src/server/providerListingsApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/admin/service-catalog/:id/draft` | `src/server/serviceCatalogRepository.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/admin/service-catalog/:id/enabled` | `src/server/serviceCatalogRepository.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/admin/service-catalog/:id/publish` | `src/server/serviceCatalogRepository.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/admin/service-catalog/:id/rollback` | `src/server/serviceCatalogRepository.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/admin/service-catalog/:id` | `src/server/serviceCatalogRepository.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/admin/service-catalog/audit` | `src/server/serviceCatalogRepository.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/admin/service-catalog/credentials/:id/decision` | `src/server/serviceCatalogRepository.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/admin/service-catalog/credentials` | `src/server/serviceCatalogRepository.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/admin/service-catalog/documents/:id/decision` | `src/server/serviceCatalogRepository.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/admin/service-catalog/verifications` | `src/server/serviceCatalogRepository.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/admin/service-catalog` | `src/server/serviceCatalogRepository.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/admin/services/payment-claims/:id/decision` | `src/server/serviceBookingApi.ts` | Server-authoritative Edge Function/RPC required |
| PATCH | `/api/admin/users/:id/role` | `server.ts` | Server-authoritative Edge Function/RPC required |
| PATCH | `/api/admin/users/:id/status` | `server.ts` | Server-authoritative Edge Function/RPC required |
| PATCH | `/api/admin/users/:id/verify` | `server.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/admin/users` | `server.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/admin/users` | `server.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/admin/venue-disputes/:id/resolve` | `src/server/venueBookingsApi.ts` | Server-authoritative Edge Function/RPC required |
| PUT | `/api/admin/venues/categories/:id` | `src/server/venueBookingsApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/admin/venues/categories` | `src/server/venueBookingsApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/ads` | `src/server/advertisementApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/ai/quick-book` | `server.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/auth/google/authenticate` | `server.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/auth/google/url` | `server.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/auth/local-dev/session` | `server.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/auth/logout` | `server.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/auth/me` | `server.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/auth/phone/authenticate` | `server.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/auth/phone/local/request` | `server.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/auth/phone/local/verify` | `server.ts` | Server-authoritative Edge Function/RPC required |
| PATCH | `/api/auth/phone/profile` | `server.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/auth/protected/:routeTarget` | `server.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/auth/session` | `server.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/auth/super-admin/session` | `src/server/platformApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/billing/records` | `server.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/billing/run-cycle` | `server.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/bookings/atomic` | `server.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/bookings/cancellation-quote` | `src/server/platformApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/builder/audit` | `src/server/platformBuilderRepository.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/builder/entities/:key/draft` | `src/server/platformBuilderRepository.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/builder/entities/:key/publish` | `src/server/platformBuilderRepository.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/builder/entities/:key/records/:id/archive` | `src/server/platformBuilderRepository.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/builder/entities/:key/records` | `src/server/platformBuilderRepository.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/builder/entities/:key/records` | `src/server/platformBuilderRepository.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/builder/entities/:key/rollback` | `src/server/platformBuilderRepository.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/builder/entities/:key` | `src/server/platformBuilderRepository.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/builder/entities` | `src/server/platformBuilderRepository.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/builder/pages/:key/draft` | `src/server/platformBuilderRepository.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/builder/pages/:key/publish` | `src/server/platformBuilderRepository.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/builder/pages/:key/rollback` | `src/server/platformBuilderRepository.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/builder/pages/:key/versions` | `src/server/platformBuilderRepository.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/builder/pages/:key` | `src/server/platformBuilderRepository.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/builder/pages` | `src/server/platformBuilderRepository.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/builder/registry` | `src/server/platformBuilderRepository.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/builder/reports/:metric` | `src/server/platformBuilderRepository.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/business-invitations/accept` | `src/server/businessApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/business-ownership-transfers/accept` | `src/server/businessApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/businesses/:id/invitations` | `src/server/businessApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/businesses/:id/invitations` | `src/server/businessApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/businesses/:id/members` | `src/server/businessApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/businesses/:id/ownership-transfer` | `src/server/businessApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/businesses/:id` | `src/server/businessApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/businesses` | `src/server/businessApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/businesses` | `src/server/businessApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/classes/enrollments/:id/cancel` | `src/server/classEnrollmentApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/classes/enrollments` | `src/server/classEnrollmentApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/classes/enrollments` | `src/server/classEnrollmentApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/classes/listings/:listingId/batches` | `src/server/classEnrollmentApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/dev/demo-session` | `src/server/devDemoSessionApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/health/live` | `server.ts` | Cloudflare Pages/health-compatible |
| GET | `/api/health` | `server.ts` | Cloudflare Pages/health-compatible |
| GET | `/api/isolation/admin-summary` | `server.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/isolation/bookings` | `server.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/live-page-config/draft` | `src/server/platformSettingsApi.ts` | Cloudflare Pages/health-compatible |
| POST | `/api/live-page-config/publish` | `src/server/platformSettingsApi.ts` | Cloudflare Pages/health-compatible |
| POST | `/api/live-page-config/rollback` | `src/server/platformSettingsApi.ts` | Cloudflare Pages/health-compatible |
| POST | `/api/live-page-config/section-styles` | `src/server/platformSettingsApi.ts` | Cloudflare Pages/health-compatible |
| POST | `/api/live-page-config/visibility` | `src/server/platformSettingsApi.ts` | Cloudflare Pages/health-compatible |
| GET | `/api/live-page-config` | `src/server/platformSettingsApi.ts` | Cloudflare Pages/health-compatible |
| GET | `/api/live` | `server.ts` | Cloudflare Pages/health-compatible |
| POST | `/api/locations/external/autocomplete` | `src/server/locationSearchApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/locations/external/resolve` | `src/server/locationSearchApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/locations/nearest` | `src/server/locationSearchApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/login-branding` | `src/server/loginBrandingApi.ts` | Supabase/RPC or authenticated Pages-compatible read |
| GET | `/api/mail/status` | `src/server/transactionalEmail.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/marketplace/categories` | `src/server/platformApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/marketplace/listings/:id` | `src/server/platformApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/marketplace/listings` | `src/server/platformApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/media/finalize` | `src/server/mediaValidationApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/modules` | `src/server/platformApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/movies/bookings/:id/cancel` | `server.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/movies/inventory` | `server.ts` | Supabase/RPC or authenticated Pages-compatible read |
| GET | `/api/movies/my-bookings` | `server.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/movies/screens/:screenId/owner` | `server.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| PUT | `/api/movies/screens` | `server.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| PUT | `/api/movies/showtimes/:screenId` | `src/server/moviesShowtimesApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/movies/showtimes/sync` | `src/server/moviesShowtimesApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/movies/showtimes` | `src/server/moviesShowtimesApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| PATCH | `/api/movies/support/:ticketId` | `server.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/movies/support` | `server.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/notifications/clear` | `server.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/notifications/read` | `server.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/notifications/send` | `server.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/notifications` | `server.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/passes/verify` | `server.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/payments/capabilities` | `src/server/stayPayments.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/payments/create-intent` | `server.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/payments/intents/:intentId/refund` | `src/server/stayPayments.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/payments/intents/:intentId` | `src/server/stayPayments.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/payments/razorpay/create-order` | `src/server/platformApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/payments/razorpay/history` | `src/server/platformApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/payments/razorpay/order-status/:orderId` | `src/server/platformApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/payments/razorpay/verify` | `src/server/platformApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/payments/razorpay/webhook` | `src/server/platformApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/payments/sandbox/psp-webhook` | `src/server/stayPayments.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/payments/verify-upi` | `server.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/payments/webhook-settle` | `server.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/payments/webhook` | `src/server/platformApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/pg/bookings/:id/audit-trail` | `src/server/pgAdminApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/pg/bookings/:id/audit` | `src/server/pgPaymentsApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/pg/bookings/:id/cancel` | `src/server/pgPaymentsApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/pg/bookings/:id/claims` | `src/server/pgAdminApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/pg/bookings/:id/disputes` | `src/server/pgAdminApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/pg/bookings/:id/disputes` | `src/server/pgAdminApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/pg/bookings/:id/invoice` | `src/server/pgAdminApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/pg/bookings/:id/invoices` | `src/server/pgAdminApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/pg/bookings/:id/payment-intent` | `src/server/pgPaymentsApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/pg/bookings/:id/payment` | `src/server/pgPaymentsApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/pg/bookings` | `src/server/pgBookingsApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/pg/bookings` | `src/server/pgBookingsApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/pg/listings/:listingId/inventory` | `src/server/pgBookingsApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/pg/payment-capabilities` | `src/server/pgPaymentsApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/pg/payments/provider-webhook` | `src/server/pgAdminApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/pg/payments/razorpay/webhook` | `src/server/pgAdminApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/platform-settings/access` | `src/server/platformSettingsApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| PATCH | `/api/platform-settings/module-flags/:moduleKey` | `src/server/platformSettingsApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| PATCH | `/api/provider/classes/batches/:id` | `src/server/classEnrollmentApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/provider/classes/batches` | `src/server/classEnrollmentApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/provider/classes/enrollments` | `src/server/classEnrollmentApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/provider/classes/listings/:listingId/batches` | `src/server/classEnrollmentApi.ts` | Server-authoritative Edge Function/RPC required |
| DELETE | `/api/provider/listings/:id` | `src/server/providerListingsApi.ts` | Server-authoritative Edge Function/RPC required |
| PATCH | `/api/provider/listings/:id` | `src/server/providerListingsApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/provider/listings` | `src/server/providerListingsApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/provider/listings` | `src/server/providerListingsApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/provider/pg/bookings/:id/:action` | `src/server/pgPaymentsApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/provider/pg/bookings/:id/payment-claim` | `src/server/pgAdminApi.ts` | Server-authoritative Edge Function/RPC required |
| DELETE | `/api/provider/pg/listings/:listingId/blocks/:blockId` | `src/server/pgBookingsApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/provider/pg/listings/:listingId/blocks` | `src/server/pgBookingsApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/provider/pg/listings/:listingId/blocks` | `src/server/pgBookingsApi.ts` | Server-authoritative Edge Function/RPC required |
| PUT | `/api/provider/pg/listings/:listingId/inventory` | `src/server/pgBookingsApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/provider/registrations/me` | `src/server/providerListingsApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/provider/registrations` | `src/server/providerListingsApi.ts` | Server-authoritative Edge Function/RPC required |
| PATCH | `/api/provider/venue-bookings/:id/reschedule` | `src/server/venueBookingsApi.ts` | Server-authoritative Edge Function/RPC required |
| DELETE | `/api/provider/venues/:listingId/blocks/:blockId` | `src/server/venueBookingsApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/provider/venues/:listingId/blocks` | `src/server/venueBookingsApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/provider/venues/:listingId/blocks` | `src/server/venueBookingsApi.ts` | Server-authoritative Edge Function/RPC required |
| PUT | `/api/provider/venues/:listingId/booking-settings` | `src/server/venueBookingsApi.ts` | Server-authoritative Edge Function/RPC required |
| PUT | `/api/provider/venues/:listingId/seasonal-rate` | `src/server/venueBookingsApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/ready` | `server.ts` | Cloudflare Pages/health-compatible |
| POST | `/api/refunds/:refundId/reconcile-manual` | `src/server/platformApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/seats/hold` | `server.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/seats/locks` | `server.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/seats/release` | `server.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/service-catalog/:id` | `src/server/serviceCatalogRepository.ts` | Supabase/RPC or authenticated Pages-compatible read |
| GET | `/api/service-catalog` | `src/server/serviceCatalogRepository.ts` | Supabase/RPC or authenticated Pages-compatible read |
| POST | `/api/services/bookings/:id/actions` | `src/server/serviceBookingApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/services/bookings/:id/confirm-delivery` | `src/server/serviceBookingApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/services/bookings/:id/otp` | `src/server/serviceBookingApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/services/bookings/:id/payment-claim` | `src/server/serviceBookingApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/services/bookings/:id/payment-intent` | `src/server/serviceCommerceApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/services/bookings/:id/refund` | `src/server/serviceCommerceApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/services/bookings/:id/review` | `src/server/serviceBookingApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/services/bookings/:id/tracking/location` | `src/server/serviceBookingApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/services/bookings/:id/tracking` | `src/server/serviceBookingApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/services/bookings/:id/verify-otp` | `src/server/serviceBookingApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/services/bookings` | `src/server/serviceBookingApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/services/bookings` | `src/server/serviceBookingApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/services/earnings` | `src/server/serviceBookingApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/services/listings/:id/availability` | `src/server/serviceCommerceApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/services/listings/:id/profile` | `src/server/serviceCommerceApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/services/listings/:id/reviews` | `src/server/serviceBookingApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/services/payment-claims` | `src/server/serviceBookingApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/services/payment-config` | `src/server/serviceBookingApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/services/payment-intents/:id` | `src/server/serviceCommerceApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/services/payments/sandbox/webhook` | `src/server/serviceCommerceApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/services/provider/blackouts` | `src/server/serviceCommerceApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/services/provider/credentials` | `src/server/serviceCatalogRepository.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/services/provider/credentials` | `src/server/serviceCatalogRepository.ts` | Server-authoritative Edge Function/RPC required |
| PUT | `/api/services/provider/schedule` | `src/server/serviceCommerceApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/sms/send` | `src/server/platformApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/stays/:listingId/availability` | `src/server/stayApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/stays/:listingId/calendar` | `src/server/staySearchApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/stays/:listingId/holds` | `src/server/stayApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/stays/:listingId/quote` | `src/server/stayPayments.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/stays/:listingId/reviews` | `src/server/staySearchApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/stays/:listingId/room-types` | `src/server/stayApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/stays/admin/listings/:listingId/audit` | `src/server/stayAdminApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/stays/admin/listings/:listingId/review` | `src/server/stayAdminApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/stays/admin/listings` | `src/server/stayAdminApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/stays/bookings/:bookingId/cancel` | `src/server/stayApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/stays/bookings/:bookingId/qr` | `src/server/stayApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/stays/bookings/:bookingId/receipt` | `src/server/stayApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/stays/bookings/:bookingId/review` | `src/server/stayApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/stays/bookings` | `src/server/stayApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/stays/checkout` | `src/server/stayPayments.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/stays/holds/:token/confirm` | `src/server/stayApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/stays/holds/:token/release` | `src/server/stayApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/stays/holds` | `src/server/stayApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/stays/host/blocks` | `src/server/stayHostApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/stays/host/bookings/:bookingId/action` | `src/server/stayHostApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/stays/host/bookings/scan` | `src/server/stayHostApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/stays/host/bookings` | `src/server/stayHostApi.ts` | Server-authoritative Edge Function/RPC required |
| PUT | `/api/stays/host/listings/:listingId/documents` | `src/server/stayHostApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/stays/host/listings/:listingId/submit` | `src/server/stayHostApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/stays/host/listings/:listingId` | `src/server/stayHostApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/stays/host/listings` | `src/server/stayHostApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| PUT | `/api/stays/host/media-order` | `src/server/stayHostApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/stays/host/onboard` | `src/server/stayHostApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| PUT | `/api/stays/host/properties` | `src/server/stayHostApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/stays/host/room-types` | `src/server/stayHostApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/stays/host/units` | `src/server/stayHostApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/stays/hosts/:hostId` | `src/server/staySearchApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/stays/payments/razorpay/verify` | `src/server/stayPayments.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/stays/payments/razorpay/webhook` | `src/server/stayPayments.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/stays/requests` | `src/server/stayApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/stays/search` | `src/server/staySearchApi.ts` | Supabase/RPC or authenticated Pages-compatible read |
| DELETE | `/api/stays/wishlists/:listingId` | `src/server/stayApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| PUT | `/api/stays/wishlists/:listingId` | `src/server/stayApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/stays/wishlists` | `src/server/stayApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/super-admin/audit-logs/verify` | `src/server/platformApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/super-admin/bookings/action` | `src/server/platformApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/super-admin/database/backup-snapshot` | `src/server/platformApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/super-admin/database/dry-run-migration` | `src/server/platformApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/super-admin/database/rollback-snapshot` | `src/server/platformApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/super-admin/listings/action` | `src/server/platformApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/super-admin/overview` | `src/server/platformApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/super-admin/payments/action` | `src/server/platformApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/super-admin/retention/execute` | `src/server/platformApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/super-admin/users/action` | `src/server/platformApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/venue-bookings/:id/actions` | `src/server/venueBookingsApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/venue-bookings/:id/disputes` | `src/server/venueBookingsApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/venue-bookings/:id/payment-intent` | `src/server/venueBookingsApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/venue-bookings` | `src/server/venueBookingsApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/venue-bookings` | `src/server/venueBookingsApi.ts` | Server-authoritative Edge Function/RPC required |
| POST | `/api/venue-payments/sandbox/webhook` | `src/server/venueBookingsApi.ts` | Server-authoritative Edge Function/RPC required |
| GET | `/api/venues/:listingId/booking-settings` | `src/server/venueBookingsApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/venues/:listingId/calendar` | `src/server/venueBookingsApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| POST | `/api/venues/:listingId/quote` | `src/server/venueBookingsApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/venues/categories` | `src/server/venueBookingsApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |
| GET | `/api/venues/payment-capabilities` | `src/server/venueBookingsApi.ts` | Supabase Edge Function/RPC or Pages-compatible implementation required |

## Gate interpretation

- Public reads may be moved to Supabase RPC/Edge Functions only after equivalent authorization and RLS tests pass.
- Booking, payment, webhook, admin, provider, auth and notification mutations remain server-authoritative and require explicit Edge Function/RPC implementations; they are not claimed migrated by this file.
- The route proxy does not contain database, service-role, HMAC or payment secrets.
- No hosted migration, deployment, DNS change or credential change was performed.
