import { expect, test } from '@playwright/test';

test('homepage stays up when the advertisement store is unavailable', async ({ page, request }) => {
  const adsResponses: number[] = [];
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('response', (response) => {
    const { pathname } = new URL(response.url());
    if (pathname === '/api/ads') adsResponses.push(response.status());
  });

  const direct = await request.get('/api/ads');
  expect([200, 503], `GET /api/ads returned ${direct.status()}`).toContain(direct.status());

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Open All Sections & Quick Menu' })).toBeVisible({
    timeout: 30_000,
  });
  // LiveSponsoredAdsStrip is lazy and waits on homeEnhancementsReady (~1.2s idle).
  await expect.poll(async () => adsResponses.length, { timeout: 30_000 }).toBeGreaterThan(0);
  expect(adsResponses.every((status) => status === 503 || status === 200)).toBeTruthy();
  expect(pageErrors).toEqual([]);
  await expect(page.getByRole('button', { name: 'Open All Sections & Quick Menu' })).toBeVisible();
});
