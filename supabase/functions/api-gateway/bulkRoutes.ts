import type { BulkRoute } from './bulkShared.ts';
import { businessRoutes } from './businessRoutes.ts';
import { platformSettingsRoutes } from './platformSettingsRoutes.ts';
import { pgAdminRoutes } from './pgAdminRoutes.ts';
import { stayAdminRoutes } from './stayAdminRoutes.ts';
import { stayGuestRoutes } from './stayGuestRoutes.ts';
import { miscRoutes } from './miscRoutes.ts';
import { builderRoutes } from './builderRoutes.ts';
import { providerRoutes } from './providerRoutes.ts';
import { stayHostRoutes } from './stayHostRoutes.ts';
import { superAdminRoutes } from './superAdminRoutes.ts';
import { remainingRoutes } from './remainingRoutes.ts';

/** Bulk route-closure programme: route handlers registered with the Edge gateway. */
export const BULK_ROUTES: BulkRoute[] = [
  ...businessRoutes,
  ...platformSettingsRoutes,
  ...pgAdminRoutes,
  ...stayAdminRoutes,
  ...stayGuestRoutes,
  ...miscRoutes,
  ...builderRoutes,
  ...providerRoutes,
  ...stayHostRoutes,
  ...superAdminRoutes,
  ...remainingRoutes,
];

/* Inventory entries are declared inline in handler.ts IMPLEMENTED_ROUTES. */
const _UNUSED_INVENTORY: ReadonlyArray<readonly [string, string]> = [
  ['GET', '/api/businesses'],
  ['GET', '/api/businesses/:id'],
  ['POST', '/api/businesses'],
  ['PATCH', '/api/admin/businesses/:id/access'],
  ['POST', '/api/businesses/:id/invitations'],
  ['POST', '/api/business-invitations/accept'],
  ['GET', '/api/businesses/:id/members'],
  ['GET', '/api/businesses/:id/invitations'],
  ['GET', '/api/admin/businesses'],
  ['POST', '/api/businesses/:id/ownership-transfer'],
  ['POST', '/api/business-ownership-transfers/accept'],
  ['GET', '/api/admin/modules'],
  ['PUT', '/api/admin/modules/:moduleKey'],
  ['GET', '/api/admin/policies'],
  ['PUT', '/api/admin/policies'],
  ['POST', '/api/live-page-config/draft'],
  ['POST', '/api/live-page-config/publish'],
  ['POST', '/api/live-page-config/rollback'],
  ['POST', '/api/live-page-config/section-styles'],
  ['POST', '/api/live-page-config/visibility'],
  ['PATCH', '/api/platform-settings/module-flags/:moduleKey'],
  ['POST', '/api/pg/bookings/:id/disputes'],
  ['GET', '/api/pg/bookings/:id/disputes'],
  ['POST', '/api/admin/pg/disputes/:id/review'],
  ['POST', '/api/admin/pg/disputes/:id/resolve'],
  ['POST', '/api/provider/pg/bookings/:id/payment-claim'],
  ['GET', '/api/pg/bookings/:id/claims'],
  ['POST', '/api/admin/pg/claims/:id/decision'],
  ['GET', '/api/pg/bookings/:id/invoice'],
  ['GET', '/api/pg/bookings/:id/invoices'],
  ['GET', '/api/stays/admin/listings'],
  ['GET', '/api/stays/admin/listings/:listingId/audit'],
  ['POST', '/api/stays/admin/listings/:listingId/review'],
  ['POST', '/api/stays/holds'],
  ['POST', '/api/stays/requests'],
  ['GET', '/api/stays/bookings/:bookingId/qr'],
  ['GET', '/api/stays/bookings/:bookingId/receipt'],
  ['POST', '/api/stays/bookings/:bookingId/review'],
  ['POST', '/api/locations/nearest'],
  ['GET', '/api/mail/status'],
  ['POST', '/api/payments/sandbox/psp-webhook'],
];
