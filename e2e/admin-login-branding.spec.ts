import { expect, test } from '@playwright/test';
import { LOGIN_BRANDING_DEFAULTS } from '../src/lib/loginBranding';

/**
 * Admin "Login Screen & Branding" console journey.
 *
 * The local harness gets a real server-verified Admin session; the branding
 * admin endpoints are intercepted so this UI test does not require the pending
 * migration to be applied. Backend persistence/authorization is covered by
 * tests/login-branding.test.mjs and tests/login-branding-db.test.mjs.
 */
test('an Admin edits, previews, saves and publishes login branding', async ({ page, request }) => {
  const session = await request.post('/api/auth/local-dev/session', { data: { role: 'admin' } });
  test.skip(session.status() !== 200, 'local-dev admin session is unavailable');
  const { sessionToken } = await session.json();
  let state: any = {
    draft: { ...LOGIN_BRANDING_DEFAULTS },
    published: { ...LOGIN_BRANDING_DEFAULTS },
    meta: { version: 0, updatedAt: null, updatedBy: null, publishedAt: null, publishedBy: null },
    source: 'defaults',
  };
  await page.route('**/api/admin/login-branding', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...state }) });
      return;
    }
    const body = route.request().postDataJSON();
    state = {
      ...state,
      source: 'database',
      draft: body.config,
      meta: { ...state.meta, updatedAt: new Date().toISOString(), updatedBy: 'Local Admin' },
    };
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...state }) });
  });
  await page.route('**/api/admin/login-branding/publish', async (route) => {
    state = {
      ...state,
      source: 'database',
      published: state.draft,
      meta: { ...state.meta, version: state.meta.version + 1, publishedAt: new Date().toISOString(), publishedBy: 'Local Admin' },
    };
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...state }) });
  });
  await page.addInitScript((token: string) => {
    localStorage.setItem('bos_session_token_v1', token);
    localStorage.setItem('bos_entry_choice_v1', 'signed-in');
  }, String(sessionToken));

  await page.goto('/#admin', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Enterprise Super Admin Console')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Login & Branding' }).click();
  await expect(page.getByTestId('admin-login-branding')).toBeVisible();
  await expect(page.getByTestId('login-branding-preview')).toBeVisible();

  const headingInput = page.getByLabel('Login heading');
  await headingInput.fill('Welcome Back to BOS');
  await expect(page.getByTestId('login-branding-preview').getByText('Welcome Back to BOS')).toBeVisible();
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText(/Draft saved/)).toBeVisible();
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByText(/Published\. The mobile login screen/)).toBeVisible();
});
