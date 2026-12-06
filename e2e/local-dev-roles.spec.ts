import { expect, test } from '@playwright/test';

async function openApp(page: import('@playwright/test').Page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#bos-main-content')).toBeAttached({ timeout: 30_000 });
}

async function openAuthModal(page: import('@playwright/test').Page) {
  await openApp(page);
  await page.getByRole('button', { name: 'Continue with Google', exact: true }).last().click();
  await expect(page.getByText('Local development sign-in')).toBeVisible();
}

test.describe('local development Customer, Owner, Admin and Super Admin', () => {
  test('the sign-in modal exposes all four local test roles', async ({ page }) => {
    await openAuthModal(page);
    await expect(page.getByTestId('local-dev-signin-customer')).toBeVisible();
    await expect(page.getByTestId('local-dev-signin-provider')).toBeVisible();
    await expect(page.getByTestId('local-dev-signin-admin')).toBeVisible();
    await expect(page.getByTestId('local-dev-signin-super-admin')).toBeVisible();
  });

  test('an owner session cannot open the Super Admin console', async ({ page, request }) => {
    const session = await request.post('/api/auth/local-dev/session', { data: { role: 'provider' } });
    test.skip(session.status() !== 200, 'local-dev owner session is unavailable');
    const body = await session.json();
    expect(body.role).toBe('provider');
    await page.addInitScript((token: string) => {
      localStorage.setItem('bos_session_token_v1', token);
      localStorage.setItem('bos_entry_choice_v1', 'signed-in');
    }, String(body.sessionToken));
    await openApp(page);
    await page.goto('/#admin', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: /Ad Management/ })).toHaveCount(0);
    await expect(page.getByText('Enterprise Super Admin Console')).toHaveCount(0);
  });

  test('a customer session cannot open the Super Admin console', async ({ page, request }) => {
    const session = await request.post('/api/auth/local-dev/session', { data: { role: 'customer' } });
    test.skip(session.status() !== 200, 'local-dev customer session is unavailable');
    const body = await session.json();
    await page.addInitScript((token: string) => {
      localStorage.setItem('bos_session_token_v1', token);
      localStorage.setItem('bos_entry_choice_v1', 'signed-in');
    }, String(body.sessionToken));
    await openApp(page);
    await page.goto('/#admin', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: /Ad Management/ })).toHaveCount(0);
    await expect(page.getByText('Enterprise Super Admin Console')).toHaveCount(0);
  });

  test('an Admin session can open the admin console without Super Admin scope', async ({ page, request }) => {
    const session = await request.post('/api/auth/local-dev/session', { data: { role: 'admin' } });
    test.skip(session.status() !== 200, 'local-dev admin session is unavailable');
    const body = await session.json();
    expect(body.role).toBe('admin');
    expect(body.scope).not.toBe('super_admin');
    await page.addInitScript((token: string) => {
      localStorage.setItem('bos_session_token_v1', token);
      localStorage.setItem('bos_entry_choice_v1', 'signed-in');
    }, String(body.sessionToken));
    await page.goto('/#admin', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Enterprise Super Admin Console')).toBeVisible({ timeout: 30_000 });
  });

  test('a Super Admin session can open the admin console', async ({ page, request }) => {
    const session = await request.post('/api/auth/local-dev/session', { data: { role: 'super_admin' } });
    test.skip(session.status() !== 200, 'local-dev Super Admin session is unavailable');
    const body = await session.json();
    expect(body.scope).toBe('super_admin');
    await page.addInitScript((token: string) => {
      localStorage.setItem('bos_session_token_v1', token);
      localStorage.setItem('bos_entry_choice_v1', 'signed-in');
    }, String(body.sessionToken));
    await page.goto('/#admin', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: /Ad Management/ })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('Enterprise Super Admin Console')).toBeVisible();
  });
});
