import { expect, test, type Page } from '@playwright/test';

const BASE_URL = process.env.E2E_BASE_URL || '';

test.describe('Legacy Classes Style 4 routes', () => {
  test.skip(!BASE_URL, 'E2E_BASE_URL is not configured for this run.');

  async function dismissPrivacy(page: Page) {
    const essentialOnly = page.getByRole('button', { name: 'Essential only', exact: true });
    for (let attempt = 0; attempt < 12; attempt += 1) {
      if (await essentialOnly.isVisible().catch(() => false)) {
        await essentialOnly.click();
        await expect(essentialOnly).toBeHidden();
        return;
      }
      await page.waitForTimeout(200);
    }
  }

  async function openLegacy(page: Page, hash = '/#classes/style4') {
    await page.addInitScript(() => {
      try { localStorage.setItem('bos_entry_choice_v1', 'guest'); } catch { /* ignore */ }
    });
    await page.goto(hash, { waitUntil: 'domcontentloaded' });
    await dismissPrivacy(page);
    const style5 = page.getByTestId('classes-style5');
    if (!(await style5.isVisible().catch(() => false))) {
      const classesTab = page.getByRole('button', { name: 'Classes', exact: true }).first();
      if (await classesTab.isVisible().catch(() => false)) await classesTab.click();
      await page.evaluate(() => { if (!window.location.hash.includes('classes')) window.location.hash = 'classes/style5'; });
    }
    await expect(style5).toBeVisible({ timeout: 30_000 });
  }

  test('Style 1–4 links resolve to Style 5', async ({ page }) => {
    for (const legacy of ['/#classes/style1', '/#classes/style2', '/#classes/style3', '/#classes/style4']) {
      await openLegacy(page, legacy);
      expect(page.url()).toMatch(/#classes\/style5/);
      await expect(page.getByRole('button', { name: /^Style [1-4]$/ })).toHaveCount(0);
    }
  });

  test('admissions explorer opens inside Style 5', async ({ page }) => {
    await openLegacy(page);
    await page.getByTestId('classes-style5-nav').getByRole('button', { name: 'Admissions' }).click();
    const rail = page.getByRole('complementary', { name: 'Academic categories' });
    await expect(rail).toBeVisible({ timeout: 15_000 });
    await expect(rail.getByRole('button', { name: 'School', exact: true })).toBeVisible();
    expect(page.url()).toMatch(/#classes\/style5/);
  });

  test('mobile academic rail is a horizontal scroller', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openLegacy(page);
    await page.getByTestId('classes-style5-nav').getByRole('button', { name: 'Admissions' }).click();
    const rail = page.getByRole('complementary', { name: 'Academic categories' });
    await expect(rail).toBeVisible({ timeout: 15_000 });
    expect(await rail.evaluate((node) => getComputedStyle(node).overflowX)).toMatch(/auto|scroll/);
  });
});
