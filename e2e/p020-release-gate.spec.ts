import { expect, test, type Page } from '@playwright/test';

/**
 * P0.20 Chromium release-gate journeys. Local-dev HMAC sessions only.
 * Does not call hosted Auth, Razorpay live, or production DNS.
 */

async function boot(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('bos_entry_choice_v1', 'guest');
    localStorage.setItem('bos_home_screen_style_v2', 'bento_landing_hub');
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Open All Sections & Quick Menu' })).toBeVisible({
    timeout: 30_000,
  });
}

async function sessionCookie(page: Page, role: string) {
  const session = await page.request.post('/api/auth/local-dev/session', { data: { role } });
  test.skip(session.status() !== 200, `local-dev ${role} session is unavailable`);
  const body = await session.json();
  await page.addInitScript((token: string) => {
    localStorage.setItem('bos_session_token_v1', token);
    localStorage.setItem('bos_entry_choice_v1', 'signed-in');
  }, String(body.sessionToken));
  return body;
}

test.describe('P0.20 Chromium customer, provider, admin, MarketplaceHero', () => {
  test('guest hub mounts the live-data marketplace hero', async ({ page }) => {
    await boot(page);
    await expect(page.getByTestId('marketplace-hero')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('heading', { name: /Find a space that fits your day/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Explore listings/i })).toBeVisible();
    await expect(page.getByText(/Active listings/i)).toBeVisible();
    await expect(page.getByText(/Verified listings/i)).toBeVisible();
    await page.getByRole('button', { name: /Explore listings/i }).click();
    await expect(page).toHaveURL(/#pg/);
  });

  test('customer session cannot open Super Admin', async ({ page }) => {
    await sessionCookie(page, 'customer');
    await page.goto('/#admin', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Enterprise Super Admin Console')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Ad Management/ })).toHaveCount(0);
  });

  test('provider session reaches the provider hub and is denied Super Admin', async ({ page }) => {
    await sessionCookie(page, 'provider');
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/Provider Hub|BookOurSpace Provider/i).first()).toBeVisible({
      timeout: 30_000,
    });
    await page.goto('/#admin', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Enterprise Super Admin Console')).toHaveCount(0);
  });

  test('admin session opens the admin console without Super Admin ads', async ({ page }) => {
    const body = await sessionCookie(page, 'admin');
    expect(body.role).toBe('admin');
    expect(body.scope).not.toBe('super_admin');
    await page.goto('/#admin', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Enterprise Super Admin Console')).toBeVisible({ timeout: 30_000 });
  });
});
