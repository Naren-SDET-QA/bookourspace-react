import { expect, test } from '@playwright/test';

const CREATIVE = {
  advertiserName: 'Verified Partner',
  placement: 'top_spotlight',
  targetSection: 'pg_hostels',
  targetCity: 'Hyderabad',
  targetAudience: 'students_pg',
  headline: 'Restore rehearsal campaign',
  subheadline: 'Local disposable campaign for restore-to-draft verification.',
  ctaText: 'Explore PGs',
  ctaUrlOrQuery: '#pg_hostels',
  imageUrl: 'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=900&q=80',
  badgeText: 'SPONSORED',
  startDate: '2026-11-01',
  endDate: '2026-12-31',
};

test('Super Admin restore returns an archived campaign to draft', async ({ page, request }) => {
  const session = await request.post('/api/auth/local-dev/session', { data: { role: 'super_admin' } });
  test.skip(session.status() !== 200, 'local-dev Super Admin session is unavailable');
  const sessionBody = await session.json();
  const token = String(sessionBody.sessionToken || '');
  expect(token).toBeTruthy();

  const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
  const campaignName = `Restore UI ${Date.now()}`;
  const created = await request.post('/api/admin/ads', {
    headers,
    data: { ...CREATIVE, campaignName },
  });
  expect(created.status()).toBe(200);
  const draft = (await created.json()).campaign;
  const published = await request.post(`/api/admin/ads/${draft.id}/publish`, {
    headers,
    data: { expectedRevision: draft.revision },
  });
  expect(published.status()).toBe(200);
  const live = (await published.json()).campaign;
  const archived = await request.post(`/api/admin/ads/${live.id}/archive`, {
    headers,
    data: { expectedRevision: live.revision },
  });
  expect(archived.status()).toBe(200);
  expect((await archived.json()).campaign.status).toBe('archived');

  await page.addInitScript((value) => {
    localStorage.setItem('bos_session_token_v1', value);
    localStorage.setItem('bos_entry_choice_v1', 'signed-in');
  }, token);

  await page.goto('/#admin', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: /Ad Management/ })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: /Ad Management/ }).click();
  const card = page.getByTestId(`ad-campaign-${draft.id}`);
  await expect(card).toBeVisible();
  await expect(card.getByText('archived', { exact: true })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Restore to Draft' })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Publish to App' })).toHaveCount(0);
  await card.getByRole('button', { name: 'Restore to Draft' }).click();
  await expect(page.getByText(`Campaign "${campaignName}" restored to draft.`)).toBeVisible({
    timeout: 15_000,
  });
  await expect(card.getByText('draft', { exact: true })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Publish to App' })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Restore to Draft' })).toHaveCount(0);
});
