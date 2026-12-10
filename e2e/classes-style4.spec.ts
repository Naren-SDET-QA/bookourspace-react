import { expect, test, type Page } from '@playwright/test';

const BASE_URL = process.env.E2E_BASE_URL || '';

test.describe('Classes Style 4 admissions marketplace', () => {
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

  async function openClasses(page: Page, hash = '/#classes/style4') {
    await page.addInitScript(() => {
      try { localStorage.setItem('bos_entry_choice_v1', 'guest'); } catch { /* ignore */ }
    });
    await page.goto(hash, { waitUntil: 'domcontentloaded' });
    await dismissPrivacy(page);
    await expect(page.getByTestId('classes-style4')).toBeVisible({ timeout: 30_000 });
  }

  test('bare #classes opens Style 4', async ({ page }) => {
    await openClasses(page, '/#classes');
    await expect(page.getByRole('button', { name: /^Academic Education\b/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Style 4' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('landing shows the four sections, Admissions shortcut, and academic pathways', async ({ page }) => {
    await openClasses(page);
    await expect(page.getByRole('button', { name: /^Academic Education\b/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Competitive Exams\b/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Admissions', exact: true })).toBeVisible();
    await expect(page.getByText('Academic pathways', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'School Education' })).toBeVisible();
  });

  test('Academic Education opens the academic rail and Back stays in Classes', async ({ page }) => {
    await openClasses(page);
    await page.getByRole('button', { name: /^Academic Education\b/ }).click();
    const rail = page.getByRole('complementary', { name: 'Academic categories' });
    await expect(rail).toBeVisible({ timeout: 15_000 });
    await expect(rail.getByRole('button', { name: 'School', exact: true })).toBeVisible();
    expect(page.url()).toMatch(/#classes\/academic-education/);
    await expect(page.getByLabel('Search courses')).toBeVisible();
    await page.getByRole('button', { name: '← All courses' }).click();
    await expect(rail).toBeHidden();
    expect(page.url()).toMatch(/#classes(\/style4)?/);
    await expect(page.getByRole('button', { name: /^Academic Education\b/ })).toBeVisible();
  });

  test('Competitive Exams opens its explorer and returns to Style 4', async ({ page }) => {
    await openClasses(page);
    await page.getByRole('button', { name: /^Competitive Exams\b/ }).click();
    await expect(page.getByRole('complementary', { name: 'Academic categories' })).toBeVisible({ timeout: 15_000 });
    expect(page.url()).toMatch(/#classes\/competitive-exams/);
    await page.getByRole('button', { name: '← All courses' }).click();
    await expect(page.getByRole('button', { name: /^Competitive Exams\b/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Style 4' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('Admissions shortcut opens School in the academic explorer', async ({ page }) => {
    await openClasses(page);
    await page.getByRole('button', { name: 'Admissions', exact: true }).click();
    await expect(page.getByRole('complementary', { name: 'Academic categories' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('complementary', { name: 'Academic categories' }).getByRole('button', { name: 'School', exact: true })).toHaveAttribute('aria-pressed', 'true');
  });

  test('mobile academic rail is a horizontal scroller', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openClasses(page);
    await page.getByRole('button', { name: /^Academic Education\b/ }).click();
    const rail = page.getByRole('complementary', { name: 'Academic categories' });
    await expect(rail).toBeVisible({ timeout: 15_000 });
    const overflowX = await rail.evaluate((node) => getComputedStyle(node).overflowX);
    expect(overflowX).toMatch(/auto|scroll/);
  });
});
