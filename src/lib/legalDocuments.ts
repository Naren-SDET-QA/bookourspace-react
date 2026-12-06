export type LegalDocumentId = 'privacy' | 'terms' | 'account-deletion' | 'refund-policy';

export interface LegalDocument {
  id: LegalDocumentId;
  path: string;
  title: string;
  updated: string;
  sections: Array<{ heading: string; paragraphs: string[] }>;
}

const UPDATED = '30 November 2026';
const CONTACT = 'support@bookourspace.in';

export const LEGAL_DOCUMENTS: Record<LegalDocumentId, LegalDocument> = {
  privacy: {
    id: 'privacy',
    path: '/privacy',
    title: 'BookOurSpace Privacy Notice',
    updated: UPDATED,
    sections: [
      {
        heading: 'Who we are',
        paragraphs: [
          'BookOurSpace is a marketplace for paying-guest stays, classes, function halls, home services, hotels, and movie showtimes in India. This notice describes data the web and API application actually collect and use. Independent legal counsel has not certified this text.',
          `Operator contact: ${CONTACT}.`,
        ],
      },
      {
        heading: 'Data we process',
        paragraphs: [
          'Google account identity (name, email, subject) after you sign in with Google. Email/password accounts are not offered in this application.',
          'Profile details you submit (display name, phone, bio, private profile media).',
          'Listings, bookings, wishlists, reviews, support messages, and provider business records you create.',
          'Payment records required to take or refund a booking (Razorpay identifiers, UPI references you submit, Pay After Service / pay-at-hotel status). Card PAN is not stored by BookOurSpace.',
          'Approximate or precise location only when you use live GPS helper tracking or a location picker. Browser geolocation is requested on that action.',
          'Device session tokens issued by the BookOurSpace API after Google verification. Tokens are HMAC-signed and can be revoked.',
          'Essential cookies or local storage for sign-in, bookings, and (if you allow campaign tags) UTM values on this device. Native apps skip the cookie banner.',
        ],
      },
      {
        heading: 'Why we process it',
        paragraphs: [
          'To create and honour bookings, show your trips and jobs, verify payments, prevent fraud, moderate listings, and operate Super Admin review.',
          'We do not sell personal data. We do not run third-party advertising pixels in this application. Sponsored campaign creatives are first-party marketplace ads without click or impression tracking in the initial release.',
        ],
      },
      {
        heading: 'Sharing',
        paragraphs: [
          'Providers see the booking details needed to fulfil an order. Super Admins see records required for review and disputes.',
          'Infrastructure processors: Google (Sign-In), Supabase (Auth, database, storage), the Cloud Run host when production is deployed, and Razorpay when you pay online.',
        ],
      },
      {
        heading: 'Retention and deletion',
        paragraphs: [
          'You may close your account in the app (Profile → Delete Account) or via the account-deletion page. Closure revokes sessions and removes profile contact details.',
          'Booking, payment, refund, dispute, and audit records are retained for operational and legal records.',
          'Super Admin accounts cannot be closed through the self-serve API.',
        ],
      },
      {
        heading: 'Your requests',
        paragraphs: [
          `Email ${CONTACT} to access, correct, or ask questions about personal data. We may need a recent Google sign-in to confirm it is you.`,
        ],
      },
    ],
  },
  terms: {
    id: 'terms',
    path: '/terms',
    title: 'BookOurSpace Terms of Use',
    updated: UPDATED,
    sections: [
      {
        heading: 'The service',
        paragraphs: [
          'BookOurSpace lists third-party PG, classes, venues, services, stays, and showtimes. Providers, not BookOurSpace, supply the underlying stay, class, hall, or service unless a listing says otherwise.',
          'These terms apply to the web application and API. Independent legal counsel has not certified this text.',
        ],
      },
      {
        heading: 'Accounts',
        paragraphs: [
          'You sign in with Google. You must be able to use that Google account. Do not share your session. We may suspend accounts for fraud, abuse, or unpaid chargebacks.',
        ],
      },
      {
        heading: 'Bookings and payments',
        paragraphs: [
          'A booking is confirmed only after the server records it. Client flags, screenshots, or an unverified UPI reference are not proof of payment.',
          'Online stays payments use Razorpay when configured. Pay at hotel / pay after service remains unpaid until the host or provider confirms according to server rules.',
          'Prices, taxes, and availability can change until checkout succeeds. Demo or fixture listings are not live inventory.',
          'Cancellation and refund windows are published at /refund-policy. Listing-level policy text is informational until the server quote and payment status agree.',
        ],
      },
      {
        heading: 'Listings and conduct',
        paragraphs: [
          'Providers warrant that listings, photos, licences, and prices are accurate and lawful. Super Admin review does not make BookOurSpace the owner of the property or service.',
          'Do not upload malware, others’ personal data without permission, or prohibited content. We may remove listings and media.',
        ],
      },
      {
        heading: 'Liability',
        paragraphs: [
          'BookOurSpace provides the marketplace software. Stay, transport, class quality, and on-site safety remain with the provider and guest. To the extent permitted by Indian law, we are not liable for indirect loss. Nothing here limits liability that cannot be limited by law.',
        ],
      },
      {
        heading: 'Contact',
        paragraphs: [
          `Questions: ${CONTACT}.`,
        ],
      },
    ],
  },
  'refund-policy': {
    id: 'refund-policy',
    path: '/refund-policy',
    title: 'BookOurSpace Cancellation and Refund Policy',
    updated: UPDATED,
    sections: [
      {
        heading: 'How refunds are decided',
        paragraphs: [
          'The server computes cancellation quotes and refund amounts. A listing card, chat message, screenshot, or unverified UPI reference does not create a refund.',
          'Online refunds move money only after a verified payment exists and the payment provider accepts the refund. Pay at hotel / pay after service stays unpaid until the host or provider confirms; cancelling an unpaid booking releases inventory and does not send money.',
          `Questions: ${CONTACT}. Independent legal counsel has not certified this text.`,
        ],
      },
      {
        heading: 'Hotels and stays',
        paragraphs: [
          'The cancellation quote uses the listing policy the host saved: flexible, moderate (default), strict, or non_refundable, plus the listing free-cancellation hours (default 48, measured to 12:00 Asia/Kolkata on check-in).',
          'Moderate (default): 100% of a verified payment at or beyond the free-cancellation hours; 50% from 24 hours up to that window; 0% inside 24 hours. Flexible: 100% only at or beyond the free-cancellation hours, otherwise 0%. Strict: 100% at or beyond 168 hours, 50% at or beyond 48 hours, otherwise 0%. Non-refundable: 0%.',
          'Cancelling a paid stay releases inventory and returns a quote. Money moves only if a later verified provider or Super Admin refund succeeds. Super Admin stay refunds currently use a 48/24/0 hour table and can differ from the listing quote. Pay at hotel bookings are unpaid until the host confirms collection; cancelling them does not create a Razorpay refund.',
        ],
      },
      {
        heading: 'Classes',
        paragraphs: [
          'Confirmed class enrollments quote FREE_CANCELLATION_48H when the batch start is 48 hours or more away (100% of a verified fee), STANDARD_CANCELLATION_24H at 24–48 hours (75%), LATE_CANCELLATION_UNDER_24H inside 24 hours (50%), and CANCELLATION_WINDOW_CLOSED after start (0%). Hours use the batch timezone (default Asia/Kolkata).',
          'Unpaid enrollments release the seat. They do not generate a provider refund. Online class capture is not configured in this application, so live enrollments are pay-at-institute or free.',
        ],
      },
      {
        heading: 'Venues, PG, and home services',
        paragraphs: [
          'Venue cancellations follow the booking’s recorded policy (default 48 free-cancel hours at 100%) and dispute path. A positive quote sets refund_pending; the server does not call a production payment provider for venues.',
          'PG: cancellations are refused on or after the move-in date. Verified PG payments quote 100% at or beyond 48 hours before move-in (India time), 50% at or beyond 24 hours, and 0% inside 24 hours. Paid cancel holds the bed until a Super Admin refund completes. Offline collection claims are not treated as verified card/UPI capture.',
          'Service bookings may be cancelled by the customer only while status is requested or accepted. There is no hours-based refund table. A Super Admin may refund a provider-verified sandbox payment through the server refund route. Production service refunds remain unavailable until a payment adapter is configured.',
        ],
      },
      {
        heading: 'Movies',
        paragraphs: [
          'Movie showtimes are discovery-only in this application. Ticket booking, capture, and refunds are not offered.',
        ],
      },
    ],
  },
  'account-deletion': {
    id: 'account-deletion',
    path: '/account-deletion',
    title: 'Delete your BookOurSpace account',
    updated: UPDATED,
    sections: [
      {
        heading: 'In the app',
        paragraphs: [
          'Open Profile → Delete Account. Type CLOSE and confirm. You must have signed in with Google recently. The server calls account closure; the browser cannot delete the account by itself.',
        ],
      },
      {
        heading: 'If you uninstalled the app',
        paragraphs: [
          `Email ${CONTACT} from the Google account you used to sign in. Ask for account deletion. We will match the Google subject to the profile and run the same closure path, or explain if a Super Admin review is required.`,
          'This page exists so Google Play and the App Store have a web address for account deletion without opening the installed app.',
        ],
      },
      {
        heading: 'What is removed and what is kept',
        paragraphs: [
          'Closure revokes active sessions and removes profile contact details (name, email on the profile, phone, bio, private profile media where the closure function deletes them).',
          'Booking, payment, refund, dispute, and audit records are retained for operational and legal records.',
          'Super Admin accounts cannot be closed through self-serve deletion.',
        ],
      },
    ],
  },
};

export function legalDocument(id: LegalDocumentId): LegalDocument {
  return LEGAL_DOCUMENTS[id];
}
