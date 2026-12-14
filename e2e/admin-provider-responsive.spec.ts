import { expect, test } from '@playwright/test';

/**
 * Responsive Admin and Owner surfaces from a 320px phone to a 3840px display.
 * Uses real server-verified local sessions; performs read-only layout checks.
 */
const WIDTHS = [320, 360, 390, 430, 768, 1024, 1366, 1920, 3840];

async function signIn(page: import('@playwright/test').Page, role: string): Promise<boolean> {
  const response = await page.request.post('/api/auth/local-dev/session', { data: { role } });
  if (response.status() !== 200) return false;
  const { sessionToken } = await response.json();
  await page.addInitScript((token: string) => {
    localStorage.setItem('bos_session_token_v1', token);
    localStorage.setItem('bos_entry_choice_v1', 'signed-in');
  }, String(sessionToken));
  return true;
}

async function documentOverflow(page: import('@playwright/test').Page) {
  return page.evaluate(() => ({
    client: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
  }));
}

test('Admin console keeps all sections and layout within every viewport', async ({ page }) => {
  test.setTimeout(180_000);
  test.skip(!(await signIn(page, 'super_admin')), 'local-dev Super Admin session is unavailable');
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width >= 1024 ? 900 : 844 });
    await page.goto('/#admin', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Enterprise Super Admin Console')).toBeVisible({ timeout: 30_000 });
    const nav = page.locator('aside nav button');
    await expect(nav, `Admin nav at ${width}px`).toHaveCount(20);
    const size = await documentOverflow(page);
    expect(size.scroll, `Admin overflow at ${width}px: ${size.scroll}/${size.client}`).toBeLessThanOrEqual(size.client + 2);
  }
});

test('Provider workspace stays within every viewport', async ({ page }) => {
  test.setTimeout(180_000);
  test.skip(!(await signIn(page, 'provider')), 'local-dev provider session is unavailable');
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/#provider', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(300);
    const size = await documentOverflow(page);
    expect(size.scroll, `Provider overflow at ${width}px: ${size.scroll}/${size.client}`).toBeLessThanOrEqual(size.client + 2);
  }
});
