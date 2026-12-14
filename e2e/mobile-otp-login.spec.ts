import { expect, test, type Page } from '@playwright/test';

/**
 * Reference-matched mobile login: phone → OTP → trusted role dashboard.
 *
 * The local harness returns a simulated development OTP (no SMS gateway), which
 * keeps the run offline. The same screen uses Supabase phone OTP in production.
 */

async function openLogin(page: Page) {
  await page.goto('/');
  await page.evaluate(() => {
    try { localStorage.removeItem('bos_entry_choice_v1'); } catch { /* ignore */ }
  });
  await page.reload();
  await expect(page.getByTestId('entry-phone-sign-in')).toBeVisible({ timeout: 30_000 });
  await page.getByTestId('entry-phone-sign-in').click();
  const dialog = page.getByTestId('mobile-otp-login');
  await expect(dialog).toBeVisible();
  return dialog;
}

function uniquePhone(): string {
  const suffix = String(Date.now()).slice(-9);
  return `9${suffix}`;
}

async function signInWithPhone(page: Page) {
  const dialog = await openLogin(page);
  await expect(dialog.getByRole('heading', { name: 'Login with Mobile Number' })).toBeVisible();
  await expect(dialog.getByText('Get OTP to continue')).toBeVisible();
  await expect(dialog.getByPlaceholder('Enter Mobile Number')).toBeVisible();
  await expect(dialog.getByRole('button', { name: /Send OTP/ })).toBeVisible();
  // Reference design has no additional authentication controls.
  await expect(dialog.getByRole('button', { name: /Google|Guest|Tenant|Owner|Admin|Staff|Email/i })).toHaveCount(0);

  const phone = uniquePhone();
  await page.getByTestId('phone-input').fill(phone);
  await page.getByTestId('phone-continue').click();

  const devCodeLocator = page.getByTestId('otp-dev-code');
  await expect(devCodeLocator).toBeVisible({ timeout: 20_000 });
  const devCode = String(await devCodeLocator.textContent()).match(/\d{6}/)?.[0];
  expect(devCode, 'the local harness must expose the development OTP').toBeTruthy();

  await page.getByTestId('otp-input').fill(devCode!);
  await page.getByTestId('otp-verify').click();
  return phone;
}

test('reference login screen signs in with mobile OTP and reaches the marketplace', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  const phone = await signInWithPhone(page);

  const locationStep = page.getByTestId('location-access-step');
  await expect(locationStep).toBeVisible({ timeout: 30_000 });
  await page.getByTestId('location-skip').click();

  await expect(page.getByRole('button', { name: 'Open All Sections & Quick Menu' })).toBeVisible({ timeout: 30_000 });
  await expect(locationStep).toHaveCount(0);

  const nav = page.getByRole('navigation', { name: 'Bottom Navigation' });
  await nav.getByRole('button', { name: 'Profile' }).click();
  const profile = page.getByRole('region', { name: 'Profile' });
  await expect(profile.getByRole('heading', { name: /BookOurSpace User/ })).toBeVisible();
  await expect(profile.getByText(`+91${phone}`)).toBeVisible();
  await expect(profile.getByText('Verified Member')).toBeVisible();
  await expect(profile.getByRole('button', { name: 'My Properties & Enquiries' })).toBeVisible();

  expect(errors, `uncaught page errors: ${errors.join(' | ')}`).toHaveLength(0);
});

test('reference login layout stays proportional without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const dialog = await openLogin(page);
  await expect(dialog.getByRole('heading', { name: 'Login with Mobile Number' })).toBeVisible();

  const metrics = await page.evaluate(() => {
    const card = document.querySelector('.bos-login-card') as HTMLElement;
    const shell = document.querySelector('.bos-login-input-shell') as HTMLElement;
    const button = document.querySelector('.bos-login-button') as HTMLElement;
    return {
      cardWidth: card.getBoundingClientRect().width,
      shellWidth: shell.getBoundingClientRect().width,
      buttonWidth: button.getBoundingClientRect().width,
      viewportWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
    };
  });
  expect(metrics.cardWidth).toBeLessThan(metrics.viewportWidth);
  expect(Math.abs(metrics.shellWidth - metrics.buttonWidth)).toBeLessThan(1);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.viewportWidth + 1);
});

test('enabling device location continues to search', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 17.385, longitude: 78.4867 });

  await signInWithPhone(page);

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
