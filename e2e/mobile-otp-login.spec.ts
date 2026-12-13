import { expect, test, type Page } from '@playwright/test';

/**
 * Mobile OTP login → complete profile → enable/skip location → marketplace → profile.
 *
 * Runs against the isolated local harness, where the server returns a simulated
 * development OTP (no SMS gateway needed). The same screen uses Supabase phone
 * OTP in production.
 */

async function openWelcome(page: Page) {
  await page.goto('/');
  await page.evaluate(() => {
    try { localStorage.removeItem('bos_entry_choice_v1'); } catch { /* ignore */ }
  });
  await page.reload();
  await expect(page.getByTestId('entry-phone-sign-in')).toBeVisible({ timeout: 30_000 });
}

/** Unique per run so the new-user profile step is exercised deterministically. */
function uniquePhone(): string {
  const suffix = String(Date.now()).slice(-9);
  return `9${suffix}`;
}

async function signInWithPhone(page: Page, phone: string, name: string) {
  await page.getByTestId('entry-phone-sign-in').click();
  const dialog = page.getByTestId('mobile-otp-login');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Welcome Back' })).toBeVisible();

  await page.getByTestId('phone-input').fill(phone);
  await page.getByTestId('phone-continue').click();

  const devCodeLocator = page.getByTestId('otp-dev-code');
  await expect(devCodeLocator).toBeVisible({ timeout: 20_000 });
  const devCode = String(await devCodeLocator.textContent()).match(/\d{6}/)?.[0];
  expect(devCode, 'the local harness must expose the development OTP').toBeTruthy();

  await page.getByTestId('otp-input').fill(devCode!);
  await page.getByTestId('otp-verify').click();

  // A brand-new number shows the profile step; a returning number goes straight
  // to the location step. Accept either without weakening the assertions.
  const nameInput = page.getByTestId('profile-name');
  const locationStep = page.getByTestId('location-access-step');
  await expect(nameInput.or(locationStep)).toBeVisible({ timeout: 20_000 });
  if (await nameInput.isVisible().catch(() => false)) {
    await nameInput.fill(name);
    await page.getByTestId('profile-terms').check();
    await page.getByTestId('profile-continue').click();
  }
}

test('mobile OTP login completes the profile and reaches the marketplace profile', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await openWelcome(page);
  const phone = uniquePhone();
  await signInWithPhone(page, phone, 'E2E OTP User');

  const locationStep = page.getByTestId('location-access-step');
  await expect(locationStep).toBeVisible({ timeout: 30_000 });
  await page.getByTestId('location-skip').click();

  await expect(page.getByRole('button', { name: 'Open All Sections & Quick Menu' })).toBeVisible({ timeout: 30_000 });
  await expect(locationStep).toHaveCount(0);

  const nav = page.getByRole('navigation', { name: 'Bottom Navigation' });
  await nav.getByRole('button', { name: 'Profile' }).click();
  const profile = page.getByRole('region', { name: 'Profile' });
  await expect(profile.getByRole('heading', { name: 'E2E OTP User' })).toBeVisible();
  await expect(profile.getByText(`+91${phone}`)).toBeVisible();
  await expect(profile.getByText('Verified Member')).toBeVisible();
  await expect(profile.getByRole('button', { name: 'My Properties & Enquiries' })).toBeVisible();
  await expect(profile.getByRole('button', { name: 'Contact Us' })).toBeVisible();

  expect(errors, `uncaught page errors: ${errors.join(' | ')}`).toHaveLength(0);
});

test('enabling device location continues to search', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 17.385, longitude: 78.4867 });

  await openWelcome(page);
  await signInWithPhone(page, uniquePhone(), 'E2E Location User');

  const locationStep = page.getByTestId('location-access-step');
  await expect(locationStep).toBeVisible({ timeout: 30_000 });
  await page.getByTestId('enable-location').click();

  const locationContinue = page.getByTestId('location-continue');
  await expect(locationContinue).toBeVisible({ timeout: 30_000 });
  await locationContinue.click();

  await expect(page.getByRole('button', { name: 'Open All Sections & Quick Menu' })).toBeVisible({ timeout: 30_000 });
  const stored = await page.evaluate(() => localStorage.getItem('bos_last_location_v1'));
  expect(stored, 'the device location is persisted locally').toContain('latitude');
});
