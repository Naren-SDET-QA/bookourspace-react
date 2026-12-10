import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('PG booking calendar allows today and still blocks past dates', () => {
  const panel = source('src/components/PgBookingPanel.tsx');
  assert.match(panel, /function todayLocal/);
  assert.match(panel, /useState\(todayLocal\)/);
  assert.match(panel, /min=\{todayLocal\(\)\} value=\{moveIn\}/);
  assert.match(panel, /clampDateToMin\(event\.target\.value, todayLocal\(\)\)/);
});

test('PG Style 3 uses the compact two-up cards and its own detail page', () => {
  const section = source('src/components/PGSectionExperience.tsx');
  assert.match(section, /import \{ PgStyleThreeCards \} from '\.\/pg\/PgStyleThreeCards'/);
  assert.match(section, /import \{ PgStyleThreeDetail \} from '\.\/pg\/PgStyleThreeDetail'/);
  assert.match(section, /experienceTab === 'style3' && state === 'results'/);
  assert.match(section, /<PgStyleThreeCards/);
  assert.match(section, /<PgStyleThreeDetail/);
  assert.doesNotMatch(section, /<StyleThreeList[\s\S]*PGs style 3 list/);
});

test('PG Style 1 and Style 2 keep the original card and detail flow', () => {
  const section = source('src/components/PGSectionExperience.tsx');
  assert.match(section, /<PGListingCard/);
  assert.match(section, /experienceTab !== 'style3' && \(/);
  assert.match(section, /aria-labelledby="pg-detail-title"/);
  assert.match(section, /<PgBookingPanel listingId=\{selected\.id\}/);
  assert.match(section, /PgPhotoSideView/);
  assert.match(section, /Call the owner to confirm rent/);
  assert.doesNotMatch(section, /Book Visit/);
  assert.doesNotMatch(section, /Check live availability/);
});

test('App routes PG listing clicks into the Style 3 section instead of generic booking modals', () => {
  const app = source('src/App.tsx');
  assert.match(app, /openPgListingInApp/);
  assert.match(app, /hashForPgListing/);
  assert.match(app, /initialListingId=\{pgOpenListingId\}/);
  assert.match(app, /handleBookListing/);
  assert.match(app, /handleEnquireListing/);
  assert.match(app, /!isPgListing\(bookingListing\)/);
  assert.match(app, /!isPgListing\(selectedDetailListing\)/);
  const card = source('src/components/ListingCard.tsx');
  assert.match(card, /isPG \? \(/);
  assert.match(card, /onEnquire\(listing\)/);
  assert.match(card, /<span className="truncate">\{currentLang === 'te' \? 'చూడండి' : 'View'\}<\/span>/);
  const section = source('src/components/PGSectionExperience.tsx');
  assert.match(section, /initialListingId/);
  assert.match(section, /initialOwnerTab/);
});

test('the Style 3 detail keeps owner contact and live booking', () => {
  const detail = source('src/components/pg/PgStyleThreeDetail.tsx');
  assert.match(detail, /import \{ PgBookingPanel \}/);
  assert.match(detail, /<PgBookingPanel listingId=\{card\.id\}/);
  assert.match(detail, /showOwnerDetails/);
  assert.match(detail, /onCall/);
  assert.match(detail, /onWhatsapp/);
  assert.match(detail, /Room Types &amp; Pricing/);
  assert.equal((detail.match(/Call Owner/g) || []).length, 0);
  assert.match(detail, /onClick=\{showOwnerDetails\}/);
  assert.equal((detail.match(/onClick=\{showOwnerDetails\}/g) || []).length, 1);
  assert.match(detail, /href=\{stickyCallHref\}/);
  assert.match(detail, /callHrefForPhone\(ownerPhone\)/);
  assert.match(detail, /aria-label=\{`Call \$\{BOS_CONTACT_PHONE\}`\}/);
  assert.match(detail, /Tap Call to see owner details/);
  assert.match(detail, /ownerRevealed/);
  assert.doesNotMatch(detail, /Book Visit/);
  assert.doesNotMatch(detail, /Check live availability/);
  assert.match(detail, /PgPhotoSideView/);
  assert.match(detail, /Open photo gallery/);
  for (const section of [
    'pg-style3-overview',
    'pg-style3-occupancy',
    'pg-style3-charges',
    'pg-style3-amenities',
    'pg-style3-rules',
    'pg-style3-location',
    'pg-style3-reviews',
  ]) {
    assert.match(detail, new RegExp(`id="${section}"`), section);
  }
  assert.match(detail, /Property Details/);
  assert.match(detail, /Occupancy/);
  assert.match(detail, /House Rules/);
  assert.match(detail, /openstreetmap\.org/);
});
