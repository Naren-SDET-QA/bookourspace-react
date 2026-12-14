import { expect, test, type Page } from '@playwright/test';
import { LOGIN_BRANDING_DEFAULTS } from '../src/lib/loginBranding';

/**
 * Remote branding delivery: the login screen consumes the published
 * configuration from the API without an app release, and falls back to the
 * pixel-matched default when the endpoint fails.
 */

async function openLogin(page: Page) {
  await page.goto('/');
  await page.evaluate(() => { try { localStorage.removeItem('bos_entry_choice_v1'); } catch { /* ignore */ } });
  await page.reload();
  await expect(page.getByTestId('entry-phone-sign-in')).toBeVisible({ timeout: 30_000 });
  await page.getByTestId('entry-phone-sign-in').click();
  return page.getByTestId('mobile-otp-login');
}

test('published branding updates the login screen without a new release', async ({ page }) => {
  const published = {
    ...LOGIN_BRANDING_DEFAULTS,
    heading: 'Welcome Back, BOS',
    subtitle: 'Enter the OTP sent to your mobile',
    tagline: 'Custom Brand Tagline',
    supportingText: 'Need help? Contact BookOurSpace support.',
    showTagline: true,
    showSupportingText: true,
    buttonColorStart: '#7c3aed',
    buttonColorEnd: '#4f46e5',
  };
  await page.route('**/api/login-branding', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, source: 'database', meta: { version: 7, updatedAt: new Date().toISOString(), updatedBy: 'Admin', publishedAt: new Date().toISOString(), publishedBy: 'Admin' }, published }),
    });
  });
  const dialog = await openLogin(page);
  await expect(dialog.getByRole('heading', { name: 'Welcome Back, BOS' })).toBeVisible();
  await expect(dialog.getByText('Enter the OTP sent to your mobile')).toBeVisible();
  await expect(dialog.getByText('Custom Brand Tagline')).toBeVisible();
  await expect(dialog.getByText('Need help? Contact BookOurSpace support.')).toBeVisible();
  const button = dialog.getByRole('button', { name: /Send OTP/ });
  await expect(button).toBeVisible();
  const background = await button.evaluate((node: Element) => getComputedStyle(node).backgroundImage);
  expect(background).toContain('rgb(124, 58, 237)');
});

test('a failed branding request keeps the pixel-matched default login', async ({ page }) => {
  await page.route('**/api/login-branding', async (route) => {
    await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'LOGIN_BRANDING_UNAVAILABLE' }) });
  });
  const dialog = await openLogin(page);
  await expect(dialog.getByRole('heading', { name: 'Login with Mobile Number' })).toBeVisible();
  await expect(dialog.getByText('Get OTP to continue')).toBeVisible();
  await expect(dialog.getByPlaceholder('Enter Mobile Number')).toBeVisible();
});
