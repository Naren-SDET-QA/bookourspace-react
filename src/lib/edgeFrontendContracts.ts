/**
 * Frontend-consumed routes that are still missing on the no-GCP Edge gateway.
 * Keep this list as a handoff to the backend agent. Do not invent payloads.
 */
export const EDGE_FRONTEND_BACKEND_DEPENDENCIES = [
  {
    method: 'PUT',
    path: '/api/stays/host/properties',
    consumer: 'StayHostWorkspace / HostStayWorkspace',
    expected: 'Authenticated stay host can persist property details for an owned listing via a reviewed RPC.',
  },
  {
    method: 'POST',
    path: '/api/stays/host/room-types',
    consumer: 'StayHostWorkspace / HostStayWorkspace',
    expected: 'Host can create or update room types for an owned property.',
  },
  {
    method: 'POST',
    path: '/api/stays/host/units',
    consumer: 'StayHostWorkspace / HostStayWorkspace',
    expected: 'Host can add or deactivate bookable units.',
  },
  {
    method: 'POST',
    path: '/api/stays/host/blocks',
    consumer: 'StayHostWorkspace / HostStayWorkspace',
    expected: 'Host can block and restore calendar dates for owned units.',
  },
  {
    method: 'PUT',
    path: '/api/stays/host/media-order',
    consumer: 'HostStayWorkspace',
    expected: 'Host can persist photo order and cover using durable media ids.',
  },
  {
    method: 'POST',
    path: '/api/stays/host/bookings/:bookingId/action',
    consumer: 'StayHostWorkspace',
    expected: 'Host approve/reject/check-in/check-out/collect_payment without service_role request sweep.',
  },
  {
    method: 'POST',
    path: '/api/stays/host/bookings/scan',
    consumer: 'stayCheckoutClient.scanStayBookingQr',
    expected: 'Host scans a guest QR; booking state comes from PostgreSQL.',
  },
  {
    method: 'POST',
    path: '/api/stays/requests',
    consumer: 'StayCheckoutPanel requestMode',
    expected: 'Customer stay request (host approval) with server-priced totals.',
  },
  {
    method: 'POST',
    path: '/api/stays/bookings/:bookingId/self-check-in',
    consumer: 'StayTripsPanel',
    expected: 'Guest self check-in when the listing allows it.',
  },
  {
    method: 'POST',
    path: '/api/stays/bookings/:bookingId/self-check-out',
    consumer: 'StayTripsPanel',
    expected: 'Guest self check-out when the listing allows it.',
  },
  {
    method: 'GET',
    path: '/api/stays/bookings/:bookingId/qr',
    consumer: 'StayTripsPanel',
    expected: 'Guest booking QR token issued by the server.',
  },
  {
    method: 'GET',
    path: '/api/stays/bookings/:bookingId/receipt',
    consumer: 'StayTripsPanel',
    expected: 'Server-authored receipt; paid flags come from payment state.',
  },
  {
    method: 'POST',
    path: '/api/services/bookings',
    consumer: 'servicesBookingClient.createServiceBooking',
    expected: 'Atomic service-booking creation RPC; do not insert bookings from the Edge handler.',
  },
  {
    method: 'GET',
    path: '/api/ads',
    consumer: 'advertisementClient.fetchPublicAds',
    expected: 'Public ads require a granted projection or RPC; current ads tables are server-role only.',
  },
  {
    method: 'GET',
    path: '/api/login-branding',
    consumer: 'loginBrandingClient.fetchPublishedLoginBranding',
    expected: 'login_branding_config is not in canonical supabase/migrations.',
  },
  {
    method: 'GET',
    path: '/api/pg/listings/:listingId/inventory',
    consumer: 'pgBookingClient / PgBookingPanel owner date blocks',
    expected: 'Owner-authenticated inventory may include bed ids; public GET must keep beds: [].',
  },
  {
    method: 'GET',
    path: '/api/provider/listings',
    consumer: 'VenueOwnerWorkspace / PgProviderWorkspace',
    expected: 'Authenticated provider listing list scoped to auth.uid() via existing RLS. Needed before venue settings load on Edge.',
  },
] as const;
