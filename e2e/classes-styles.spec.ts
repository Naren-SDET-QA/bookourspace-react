import { expect, test, type Page } from '@playwright/test';

async function dismissWelcome(page: Page) {
  const welcome = page.getByTestId('bookourspace-welcome');
  if (await welcome.count()) {
    const guest = welcome.getByRole('button', { name: 'Explore Spaces as Guest', exact: true });
    if (await guest.isVisible().catch(() => false)) await guest.click();
  }
  const essential = page.getByRole('button', { name: 'Essential only', exact: true });
  if (await essential.isVisible().catch(() => false)) await essential.click();
}

async function openClasses(page: Page, hash = '/#classes/style5') {
  await page.addInitScript(() => {
    try { localStorage.setItem('bos_entry_choice_v1', 'guest'); } catch { /* ignore */ }
  });
  await page.goto(hash, { waitUntil: 'domcontentloaded' });
  await dismissWelcome(page);
  const style5 = page.getByTestId('classes-style5');
  if (!(await style5.isVisible().catch(() => false))) {
    const classesTab = page.getByRole('button', { name: 'Classes', exact: true }).first();
    if (await classesTab.isVisible().catch(() => false)) await classesTab.click();
    await page.evaluate(() => { if (!window.location.hash.includes('classes')) window.location.hash = 'classes/style5'; });
  }
  await expect(style5).toBeVisible({ timeout: 30_000 });
}

test.describe('Classes is Style 5 only', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('Classes always opens the Style 5 experience', async ({ page }) => {
    await openClasses(page, '/#classes');
    await expect(page.getByTestId('classes-style5')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Style [1-4]$/ })).toHaveCount(0);
    expect(page.url()).toMatch(/#classes\/style5/);

    const shortcuts = page.getByTestId('classes-style5-shortcuts');
    await expect(shortcuts.getByRole('tab', { name: 'All', exact: true })).toBeVisible();
    await expect(shortcuts.getByRole('tab', { name: 'Courses', exact: true })).toBeVisible();
    await expect(shortcuts.getByRole('tab', { name: 'Live classes' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Search by voice' })).toBeVisible();
  });

  test('every legacy Classes route resolves to Style 5', async ({ page }) => {
    const routes = [
      '/#classes/style1',
      '/#classes/style2',
      '/#classes/style3',
      '/#classes/style4',
      '/#classes/style5',
      '/#classes/4/academic-education',
      '/#classes/5/personal-hobbies',
    ];
    for (const route of routes) {
      await openClasses(page, route);
      await expect(page.getByTestId('classes-style5')).toBeVisible();
      expect(page.url()).toMatch(/#classes\/style5/);
    }
  });

  test('category and subcategory ribbons filter the catalogue', async ({ page }) => {
    await openClasses(page);
    const shortcuts = page.getByTestId('classes-style5-shortcuts');
    await shortcuts.getByRole('tab', { name: 'Academic courses' }).click();
    const subcategories = page.getByTestId('classes-style5-subcategories');
    await expect(subcategories).toBeVisible();
    await subcategories.getByRole('button', { name: /CBSE syllabus coaching/ }).click();
    await expect(page.getByTestId('classes-style5')).toBeVisible();
    expect(page.url()).toMatch(/#classes\/style5/);
  });

  test('live classes sections and Join open', async ({ page }) => {
    await openClasses(page);
    await page.getByTestId('classes-style5-shortcuts').getByRole('tab', { name: 'Live classes' }).click();
    await expect(page.getByText('Sports Classes')).toBeVisible();
    await expect(page.getByText('Motivational Classes')).toBeVisible();
    await page.getByRole('button', { name: /Join Now/ }).first().click();
    await expect(page.getByRole('dialog', { name: 'Join class' })).toBeVisible();
  });

  test('admissions pathways open the explorer in Style 5', async ({ page }) => {
    await openClasses(page);
    await page.getByTestId('classes-style5-nav').getByRole('button', { name: 'Admissions' }).click();
    await expect(page.getByTestId('classes-style5-admissions')).toBeVisible();
    await expect(page.getByTestId('classes-stream-explorer')).toBeVisible();
    expect(page.url()).toMatch(/#classes\/style5/);
  });
});

test.describe('Classes Style 5 mobile', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('Style 5 fits the phone without horizontal overflow', async ({ page }) => {
    await openClasses(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);

    const shortcuts = page.getByTestId('classes-style5-shortcuts');
    const overflowX = await shortcuts.evaluate((node) => getComputedStyle(node).overflowX);
    expect(overflowX).toMatch(/auto|scroll|overlay/);

    await page.getByRole('button', { name: 'Search by voice' }).click();
    await expect(page.getByTestId('classes-style5')).toBeVisible();
  });
});
