import assert from 'node:assert/strict';
import test from 'node:test';
import { Pool } from 'pg';
import { AdvertisementRepository } from '../src/server/advertisementRepository.ts';
import { AdvertisementError } from '../src/server/advertisementValidation.ts';

const url = String(process.env.BOS_ADVERTISEMENT_TEST_DATABASE_URL || '').trim();
const ADMIN = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', role: 'admin' };
const SUPER = { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', role: 'super_admin' };

const draftInput = {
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
  startDate: '2026-11-01',
  endDate: '2026-12-31',
};

test('advertisement repository enforces role, lifecycle, expiry and public projection', { skip: !url }, async () => {
  const pool = new Pool({ connectionString: url, max: 4 });
  const repo = new AdvertisementRepository(pool);
  try {
    const grants = await pool.query(
      `select grantee
         from information_schema.role_table_grants
        where table_schema = 'public'
          and table_name in ('ad_campaigns', 'ad_campaign_audit')
          and grantee in ('anon', 'authenticated', 'public')`,
    );
    assert.equal(grants.rowCount, 0);

    const anonDenied = await pool.query(
      `select has_table_privilege('anon', 'public.ad_campaigns', 'select') as allowed`,
    );
    assert.equal(anonDenied.rows[0].allowed, false);

    const draft = await repo.createDraft(ADMIN, draftInput);
    assert.equal(draft.status, 'draft');
    assert.equal(draft.revision, 1);
    assert.equal(draft.targetCity, 'hyderabad');

    const publicBefore = await repo.listPublic({ section: 'pg_hostels', city: 'hyderabad' });
    assert.equal(publicBefore.length, 0);

    await assert.rejects(
      () => repo.transition(ADMIN, draft.id, 'archive', draft.revision),
      (error) => error instanceof AdvertisementError && error.code === 'SUPER_ADMIN_REQUIRED',
    );

    const published = await repo.transition(ADMIN, draft.id, 'publish', draft.revision);
    assert.equal(published.status, 'published');
    assert.equal(published.revision, 2);

    await assert.rejects(
      () => repo.transition(ADMIN, draft.id, 'publish', draft.revision),
      (error) => error instanceof AdvertisementError && error.code === 'REVISION_CONFLICT',
    );

    const live = await repo.listPublic({ section: 'pg_hostels', city: 'hyderabad' });
    assert.equal(live.length, 1);
    assert.equal(live[0].headline, draft.headline);
    assert.equal('campaignName' in live[0], false);
    assert.equal('createdBy' in live[0], false);

    const paused = await repo.transition(ADMIN, draft.id, 'pause', published.revision);
    assert.equal(paused.status, 'paused');
    assert.equal((await repo.listPublic({ section: 'pg_hostels' })).length, 0);

    const archived = await repo.transition(SUPER, draft.id, 'archive', paused.revision);
    assert.equal(archived.status, 'archived');
    const restored = await repo.transition(SUPER, draft.id, 'restore', archived.revision);
    assert.equal(restored.status, 'draft');

    const expired = await repo.createDraft(ADMIN, {
      ...draftInput,
      campaignName: 'Expired window',
      startDate: '2020-01-01',
      endDate: '2020-01-02',
    });
    await assert.rejects(
      () => repo.transition(ADMIN, expired.id, 'publish', expired.revision),
      (error) => error instanceof AdvertisementError && error.code === 'CAMPAIGN_VALIDATION_FAILED',
    );

    const adminRows = await repo.listAdmin();
    assert.ok(adminRows.some((row) => row.status === 'archived' || row.status === 'draft'));
  } finally {
    await pool.end();
  }
});
