import { expect, test } from '@playwright/test';

const ROUTES = ['/', '/#pg', '/#classes', '/#services', '/#stays', '/#venues', '/#movies'];

test('marketplace routes stay interactive without page errors', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  for (const route of ROUTES) {
    const before = pageErrors.length;
    await page.goto(route, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: 'Open All Sections & Quick Menu' })).toBeVisible({
      timeout: 30_000,
    });
    await page.waitForTimeout(1500);
    expect(pageErrors.slice(before), `pageerror on ${route}`).toEqual([]);
  }
});
