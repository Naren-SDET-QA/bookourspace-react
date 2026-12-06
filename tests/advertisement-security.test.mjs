import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  parseCampaignInput,
  validateCtaDestination,
  validateImageRef,
  AdvertisementError,
} from '../src/server/advertisementValidation.ts';

const valid = {
  campaignName: 'Hyderabad PG spotlight',
  advertiserName: 'Verified Partner',
  placement: 'top_spotlight',
  targetSection: 'pg_hostels',
  targetCity: 'Hyderabad',
  targetAudience: 'students_pg',
  headline: 'Verified PGs near HITEC City',
  subheadline: 'Zero brokerage listings with meals and Wi-Fi.',
  ctaText: 'Explore PGs',
  ctaUrlOrQuery: '#pg_hostels',
  imageUrl: 'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=900&q=80',
  badgeText: 'SPONSORED',
  startDate: '2026-12-01',
  endDate: '2026-12-31',
};

test('campaign validation accepts allowlisted creative and CTA', () => {
  const input = parseCampaignInput(valid);
  assert.equal(input.targetCity, 'hyderabad');
  assert.equal(input.ctaUrlOrQuery, '#pg_hostels');
  assert.ok(input.endAt.getTime() > input.startAt.getTime());
});

test('campaign validation rejects data URLs, script CTAs and unknown hosts', () => {
  assert.throws(() => validateImageRef('data:image/png;base64,aaaa'), AdvertisementError);
  assert.throws(() => validateCtaDestination('javascript:alert(1)'), AdvertisementError);
  assert.throws(() => validateCtaDestination('https://evil.example/phish'), AdvertisementError);
  assert.throws(
    () => parseCampaignInput({ ...valid, endDate: '2026-11-01', startDate: '2026-12-01' }),
    AdvertisementError,
  );
});

test('admin dashboard waits for server advertisement confirmation', () => {
  const dashboard = fs.readFileSync('src/components/AdminDashboard.tsx', 'utf8');
  const client = fs.readFileSync('src/lib/advertisementClient.ts', 'utf8');
  assert.match(dashboard, /const created = await createAdminAd/);
  assert.match(dashboard, /await transitionAdminAd/);
  assert.match(dashboard, /handleRestoreAd/);
  assert.match(dashboard, /Restore to Draft/);
  assert.match(dashboard, /title="Archive campaign"/);
  assert.match(dashboard, /ad\.status === 'archived'/);
  assert.match(dashboard, /ad\.status !== 'published'/);
  assert.doesNotMatch(dashboard, /saveAdminAds\(/);
  assert.match(dashboard, /server rejected the advertisement request/);
  assert.match(client, /status: ad\.status/);
  assert.doesNotMatch(client, /ad\.status === 'archived' \? 'paused'/);
});

test('customer strip reads the public advertisement API and does not fabricate clicks', () => {
  const strip = fs.readFileSync('src/components/LiveSponsoredAdsStrip.tsx', 'utf8');
  const store = fs.readFileSync('src/utils/adminEnterpriseStore.ts', 'utf8');
  assert.match(strip, /fetchPublicAds/);
  assert.doesNotMatch(strip, /loadAdminAds/);
  assert.doesNotMatch(strip, /recordAdClick/);
  assert.match(store, /Click tracking is deferred/);
});
