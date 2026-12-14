import { expect, test } from '@playwright/test';

async function openApp(page: import('@playwright/test').Page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#bos-main-content')).toBeAttached({ timeout: 30_000 });
}

async function openAuthModal(page: import('@playwright/test').Page) {
  await openApp(page);
  await page.getByRole('button', { name: 'Continue with Google', exact: true }).last().click();
  await expect(page.getByPlaceholder('admin / provider / customer')).toBeVisible();
}

const localUiEnabled = process.env.BOS_E2E_LOCAL_UI === '1';

test.describe('local development Customer, Owner, Admin and Super Admin', () => {
  test('the sign-in modal is a simple username and password form', async ({ page }) => {
    test.skip(!localUiEnabled, 'The local username/password UI runs in the dedicated BOS_E2E_LOCAL_UI=1 suite');
    await openAuthModal(page);
    await expect(page.getByPlaceholder('admin / provider / customer')).toBeVisible();
    await expect(page.getByPlaceholder('Enter password')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
    await expect(page.getByText('Demo password:')).toBeVisible();
  });

  test('a local username and password signs in as the matching role', async ({ page }) => {
    test.skip(!localUiEnabled, 'The local username/password UI runs in the dedicated BOS_E2E_LOCAL_UI=1 suite');
    await openAuthModal(page);
    await page.getByPlaceholder('admin / provider / customer').fill('provider');
    await page.getByPlaceholder('Enter password').fill('bookourspace');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByText('BookOurSpace Provider Hub')).toBeVisible({ timeout: 30_000 });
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

test.describe('admin directory and provider workspace', () => {
  test('Super Admin user directory loads real profiles and can search them', async ({ page, request }) => {
    const session = await request.post('/api/auth/local-dev/session', { data: { role: 'super_admin' } });
    test.skip(session.status() !== 200, 'local-dev super admin session is unavailable');
    const body = await session.json();

    const directory = await request.get('/api/admin/users', {
      headers: { Authorization: `Bearer ${body.sessionToken}` },
    });
    expect(directory.status()).toBe(200);
    const payload = await directory.json();
    expect(Array.isArray(payload.users)).toBe(true);
    expect(payload.users.length).toBeGreaterThan(0);
    expect(payload.users.every((user: any) => typeof user.status === 'string')).toBe(true);

    await page.addInitScript((token: string) => {
      localStorage.setItem('bos_session_token_v1', token);
      localStorage.setItem('bos_entry_choice_v1', 'signed-in');
      localStorage.setItem('bos_privacy_consent_v1', JSON.stringify({ choice: 'essential', at: '2026-01-01T00:00:00.000Z' }));
    }, String(body.sessionToken));
    await page.goto('/#admin', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /^User Management/ }).first().click();
    await expect(page.getByText('The server returned an invalid user directory.')).toHaveCount(0);
    const search = page.getByPlaceholder(/Search name, phone/i).first();
    await expect(search).toBeVisible({ timeout: 20_000 });
    await search.fill(payload.users[0].email);
    await expect(page.locator('table tbody tr')).toHaveCount(1, { timeout: 10_000 });
  });

  test('Provider workspace opens and exposes the live edit panel', async ({ page, request }) => {
    const session = await request.post('/api/auth/local-dev/session', { data: { role: 'provider' } });
    test.skip(session.status() !== 200, 'local-dev provider session is unavailable');
    const body = await session.json();
    await page.addInitScript((token: string) => {
      localStorage.setItem('bos_session_token_v1', token);
      localStorage.setItem('bos_entry_choice_v1', 'signed-in');
      localStorage.setItem('bos_privacy_consent_v1', JSON.stringify({ choice: 'essential', at: '2026-01-01T00:00:00.000Z' }));
    }, String(body.sessionToken));
    await page.goto('/#provider', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('BookOurSpace Provider Hub')).toBeVisible({ timeout: 30_000 });
    const liveEdit = page.locator('[data-testid="live-edit-entry"]').first();
    await expect(liveEdit).toBeVisible();
    await liveEdit.click();
    await expect(page.locator('[data-testid="live-edit-panel"]')).toBeVisible({ timeout: 20_000 });
  });
});

test.describe('PG and hostel administration', () => {
  test('PG admin section loads, refreshes and elevates without errors', async ({ page, request }) => {
    const session = await request.post('/api/auth/local-dev/session', { data: { role: 'super_admin' } });
    test.skip(session.status() !== 200, 'local-dev super admin session is unavailable');
    const body = await session.json();
    await page.addInitScript((token: string) => {
      localStorage.setItem('bos_session_token_v1', token);
      localStorage.setItem('bos_entry_choice_v1', 'signed-in');
      localStorage.setItem('bos_privacy_consent_v1', JSON.stringify({ choice: 'essential', at: '2026-01-01T00:00:00.000Z' }));
    }, String(body.sessionToken));

    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.goto('/#admin', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Enterprise Super Admin Console')).toBeVisible({ timeout: 30_000 });

    const started = Date.now();
    await page.getByRole('button', { name: /^PGs & Hostels/ }).first().click();
    await expect(page.getByText('PG & Hostels operations')).toBeVisible({ timeout: 20_000 });
    expect(Date.now() - started).toBeLessThan(15_000);

    await expect(page.getByText('Open disputes', { exact: true })).toBeVisible();
    await expect(page.getByText('Collection claims', { exact: true })).toBeVisible();
    await expect(page.getByText('Refunds awaiting the provider', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Refresh/ }).first()).toBeVisible();

    const bookings = await request.get('/api/admin/pg/bookings?limit=100', {
      headers: { Authorization: `Bearer ${body.sessionToken}` },
    });
    expect(bookings.status()).toBe(200);
    expect((await bookings.json()).ok).toBe(true);

    await page.getByRole('button', { name: /Refresh/ }).first().click();
    await expect(page.getByText('PG & Hostels operations')).toBeVisible();

    const elevate = page.getByRole('button', { name: /Request super administrator session/ });
    if (await elevate.count()) {
      await elevate.click();
      await expect(page.getByText(/Super administrator|Money operations/).first()).toBeVisible({ timeout: 20_000 });
    }
    expect(pageErrors).toEqual([]);
  });
});


test('signing out returns the user to the entry screen', async ({ page, request }) => {
  const session = await request.post('/api/auth/local-dev/session', { data: { role: 'customer' } });
  test.skip(session.status() !== 200, 'local-dev customer session is unavailable');
  const body = await session.json();
  await page.addInitScript((token: string) => {
    localStorage.setItem('bos_session_token_v1', token);
    localStorage.setItem('bos_entry_choice_v1', 'signed-in');
  }, String(body.sessionToken));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#root > *')).toBeAttached({ timeout: 30_000 });
  const profileTab = page.getByRole('button', { name: 'Profile', exact: true }).last();
  await expect(profileTab).toBeVisible({ timeout: 20_000 });
  await profileTab.click();
  await expect(page.getByText('Edit Personal Profile')).toBeVisible({ timeout: 10_000 });
  const signOut = page.getByRole('button', { name: 'Sign Out', exact: true }).first();
  await signOut.scrollIntoViewIfNeeded();
  await signOut.click();
  const dialog = page.getByRole('dialog').filter({ hasText: 'Sign out of BookOurSpace' });
  await dialog.getByRole('button', { name: 'Sign Out', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Continue with Google', exact: true }).last()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'Explore Spaces as Guest', exact: true }).last()).toBeVisible();
});
