import { expect, test, type Page } from '@playwright/test';

async function bootApp(page: Page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#root > *', { state: 'attached', timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Open All Sections & Quick Menu' }))
    .toBeVisible({ timeout: 30_000 });
}

test('hard refresh from stays returns to the hub and drops leftover checkout', async ({ page }) => {
  await bootApp(page);
  await page.evaluate(() => {
    window.sessionStorage.setItem('bos_stay_checkout_v1', JSON.stringify({ listingId: 'x', stayStyle: 'airbnb' }));
    window.sessionStorage.setItem('bos_stay_filters_v1', 'checkIn=2026-12-15');
    window.location.hash = '#stays';
  });
  await expect(page.locator('section[aria-label="hotel_stay section"]')).toBeVisible({ timeout: 20_000 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Open All Sections & Quick Menu' })).toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => page.evaluate(() => window.location.hash)).toBe('');
  await expect(page.locator('section[aria-label="hotel_stay section"]')).toHaveCount(0);
  await expect.poll(async () => page.evaluate(() => window.sessionStorage.getItem('bos_stay_checkout_v1'))).toBeNull();
  await expect.poll(async () => page.evaluate(() => window.sessionStorage.getItem('bos_stay_filters_v1'))).toBeNull();
});

test('relogin from a stay URL lands on the hub', async ({ page }) => {
  await bootApp(page);
  await page.evaluate(() => { window.location.hash = '#stays'; });
  await expect(page.locator('section[aria-label="hotel_stay section"]')).toBeVisible({ timeout: 20_000 });
  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent('bos-google-oauth-redirect', { detail: { user: { role: 'customer' } } }));
  });
  await expect.poll(async () => page.evaluate(() => window.location.hash)).toBe('');
  await expect(page.locator('section[aria-label="hotel_stay section"]')).toHaveCount(0);
});

test('hard refresh keeps the login hash', async ({ page }) => {
  const localUiEnabled = process.env.BOS_E2E_LOCAL_UI === '1';
  const devLogin = page.getByRole('dialog', { name: /Sign in to BookOurSpace/i });
  const googleLogin = page.getByRole('button', { name: 'Continue with Google', exact: true }).first();

  await page.goto('/#login', { waitUntil: 'domcontentloaded' });
  if (localUiEnabled) {
    await expect(devLogin).toBeVisible({ timeout: 20_000 });
  } else {
    // The username/password page is a development-only surface. In the
    // production-like harness the hash must not expose it; the supported
    // Google entry point must still be reachable.
    await expect(devLogin).toHaveCount(0);
    await expect(googleLogin).toBeVisible({ timeout: 30_000 });
  }
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect.poll(async () => page.evaluate(() => window.location.hash.toLowerCase())).toBe('#login');
  if (localUiEnabled) {
    await expect(devLogin).toBeVisible({ timeout: 20_000 });
  } else {
    await expect(devLogin).toHaveCount(0);
    await expect(googleLogin).toBeVisible({ timeout: 30_000 });
  }
});
