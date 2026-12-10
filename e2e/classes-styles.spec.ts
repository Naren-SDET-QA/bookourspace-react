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

async function openClasses(page: Page, hash = '/#classes') {
  await page.addInitScript(() => {
    try { localStorage.setItem('bos_entry_choice_v1', 'guest'); } catch { /* ignore */ }
  });
  await page.goto(hash, { waitUntil: 'domcontentloaded' });
  await dismissWelcome(page);
  const tabs = page.getByRole('group', { name: 'Classes display style' });
  if (!(await tabs.isVisible().catch(() => false))) {
    const classesTab = page.getByRole('button', { name: 'Classes', exact: true }).first();
    if (await classesTab.isVisible().catch(() => false)) await classesTab.click();
    await page.evaluate((target) => {
      const body = String(target).replace(/^\/#/, '');
      if (window.location.hash.replace('#', '') !== body) window.location.hash = body;
    }, hash);
  }
  await expect(tabs).toBeVisible({ timeout: 30_000 });
}

async function chooseStyle(page: Page, style: 1 | 2 | 3 | 4 | 5) {
  const tab = page.getByRole('button', { name: `Style ${style}`, exact: true });
  await expect(tab).toBeVisible();
  await tab.click();
  await expect(tab).toHaveAttribute('aria-pressed', 'true');
}

test.describe('Classes styles desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('Style 1–5 are selectable and keep Classes hashes', async ({ page }) => {
    await openClasses(page);
    await expect(page.getByRole('button', { name: 'Style 4', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('classes-style4')).toBeVisible();

    await chooseStyle(page, 1);
    await expect(page.getByRole('heading', { name: 'Popular programmes' })).toBeVisible();
    await expect(page.getByTestId('classes-admission-rail')).toBeVisible();
    expect(page.url()).toMatch(/#classes\/style1/);
    await expect(page.getByRole('button', { name: 'Style 1', exact: true })).toHaveAttribute('aria-pressed', 'true');

    await chooseStyle(page, 2);
    await expect(page.getByRole('heading', { name: 'Weekly timetable' })).toBeVisible();
    expect(page.url()).toMatch(/#classes\/style2/);

    await chooseStyle(page, 3);
    await expect(page.getByRole('complementary', { name: 'Explore classes by category' })).toBeVisible();
    await expect(page.getByTestId('classes-admission-rail')).toBeVisible();
    expect(page.url()).toMatch(/#classes\/style3/);

    await chooseStyle(page, 4);
    await expect(page.getByTestId('classes-style4')).toBeVisible();

    await chooseStyle(page, 5);
    const style5 = page.getByTestId('classes-style5');
    await expect(style5).toBeVisible();
    await expect(page.getByRole('button', { name: 'Search by voice' })).toBeVisible();
    expect(page.url()).toMatch(/#classes\/style5/);
  });

  test('Style 1 admission subsection opens and Back stays in Classes', async ({ page }) => {
    await openClasses(page, '/#classes/style1');
    await page.getByTestId('classes-admission-rail').getByRole('button', { name: 'School', exact: true }).click();
    await expect(page.getByRole('complementary', { name: 'Academic categories' })).toBeVisible({ timeout: 15_000 });
    expect(page.url()).toMatch(/#classes\/style1\/academic-education/);
    await page.getByRole('button', { name: '← All courses' }).click();
    await expect(page.getByRole('heading', { name: 'Popular programmes' })).toBeVisible();
    expect(page.url()).toMatch(/#classes\/style1/);
    expect(page.url()).not.toMatch(/#(pg|services|stays|movies|venues)/);
  });

  test('Style 1 Music card opens Personal hobbies, not School', async ({ page }) => {
    await openClasses(page, '/#classes/style1');
    await page.getByRole('button', { name: /Music, Dance, Arts/ }).click();
    await expect(page.getByRole('complementary', { name: 'Academic categories' })).toBeVisible({ timeout: 15_000 });
    expect(page.url()).toMatch(/#classes\/style1\/personal-hobbies/);
    await expect(page.getByText('Personal Development & Hobbies')).toBeVisible();
  });

  test('browser Back from a Style 1 subsection returns to Style 1', async ({ page }) => {
    await openClasses(page, '/#classes/style1');
    await page.getByTestId('classes-admission-rail').getByRole('button', { name: 'School', exact: true }).click();
    await expect(page.getByRole('complementary', { name: 'Academic categories' })).toBeVisible({ timeout: 15_000 });
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Popular programmes' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Style 1', exact: true })).toHaveAttribute('aria-pressed', 'true');
    expect(page.url()).toMatch(/#classes\/style1/);
  });

  test('deep links open the matching style without mixing modules', async ({ page }) => {
    await openClasses(page, '/#classes/style2');
    await expect(page.getByRole('button', { name: 'Style 2', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('heading', { name: 'Weekly timetable' })).toBeVisible();

    await page.goto('/#classes/style3', { waitUntil: 'domcontentloaded' });
    await dismissWelcome(page);
    await expect(page.getByRole('button', { name: 'Style 3', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Dance', exact: true })).toBeVisible();

    await page.goto('/#classes/style5', { waitUntil: 'domcontentloaded' });
    await dismissWelcome(page);
    await expect(page.getByRole('button', { name: 'Style 5', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('classes-style5')).toBeVisible();
  });

  test('Style 2 and Style 3 subsections stay on their parent style', async ({ page }) => {
    await openClasses(page, '/#classes/style2');
    await page.getByTestId('classes-admission-rail').getByRole('button', { name: 'School', exact: true }).click();
    await expect(page.getByRole('complementary', { name: 'Academic categories' })).toBeVisible({ timeout: 15_000 });
    expect(page.url()).toMatch(/#classes\/style2\/academic-education/);
    await page.getByRole('button', { name: '← All courses' }).click();
    await expect(page.getByRole('heading', { name: 'Weekly timetable' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Style 2', exact: true })).toHaveAttribute('aria-pressed', 'true');

    await chooseStyle(page, 3);
    await page.getByTestId('classes-admission-rail').getByRole('button', { name: 'School', exact: true }).click();
    await expect(page.getByRole('complementary', { name: 'Academic categories' })).toBeVisible({ timeout: 15_000 });
    expect(page.url()).toMatch(/#classes\/style3\/academic-education/);
    await page.getByRole('button', { name: '← All courses' }).click();
    await expect(page.getByRole('button', { name: 'Dance', exact: true })).toBeVisible();
    expect(page.url()).not.toMatch(/#(pg|services|stays|movies|venues)/);
  });

  test('search filters Style 1 course cards', async ({ page }) => {
    await openClasses(page, '/#classes/style1');
    const search = page.getByLabel('Search courses');
    await expect(search).toBeVisible();
    await search.fill('zzzz-no-class-match');
    await expect(search).toHaveValue('zzzz-no-class-match');
    await expect(page.getByText('No courses match these filters')).toBeVisible();
  });

  test('course category ribbon shows classCategories and subcategories', async ({ page }) => {
    await openClasses(page, '/#classes/style1');
    const rail = page.getByTestId('classes-taxonomy-rail');
    await expect(rail).toBeVisible();
    await expect(rail.getByRole('tab', { name: 'All Courses', exact: true })).toBeVisible();
    await expect(rail.getByRole('tab', { name: 'Academic courses' })).toBeVisible();
    await expect(rail.getByRole('tab', { name: 'Government Exams courses' })).toBeVisible();
    await expect(rail.getByRole('tab', { name: 'Software & IT courses' })).toBeVisible();
    await expect(rail.getByRole('tab', { name: 'AI & Emerging Tech courses' })).toBeVisible();

    await rail.getByRole('tab', { name: 'Academic courses' }).click();
    const subs = rail.getByRole('tablist', { name: 'Academic subcategories' });
    await expect(subs).toBeVisible();
    await expect(subs.getByRole('tab', { name: 'All', exact: true })).toBeVisible();
    await expect(subs.getByRole('tab', { name: /CBSE syllabus coaching/ })).toBeVisible();

    await rail.getByRole('tab', { name: 'Software & IT courses' }).click();
    await expect(rail.getByRole('tablist', { name: 'Software & IT subcategories' })).toBeVisible();
    await expect(rail.getByRole('tab', { name: /Python & Django programming/ })).toBeVisible();

    await rail.getByRole('tab', { name: 'All Courses', exact: true }).click();
    await expect(rail.getByRole('tablist', { name: 'Academic subcategories' })).toHaveCount(0);
  });
});

test.describe('Classes styles mobile', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('style tabs, admission rail and explorer fit the device', async ({ page }) => {
    await openClasses(page);
    const style4 = page.getByRole('button', { name: 'Style 4', exact: true });
    const box = await style4.boundingBox();
    expect(box).toBeTruthy();
    expect(box!.y + box!.height).toBeLessThanOrEqual(844);

    await chooseStyle(page, 1);
    const rail = page.getByTestId('classes-admission-rail');
    await expect(rail).toBeVisible();
    const overflowX = await rail.evaluate((node) => getComputedStyle(node).overflowX);
    expect(overflowX).toMatch(/auto|scroll|overlay/);

    await rail.getByRole('button', { name: 'School', exact: true }).click();
    const explorerRail = page.getByRole('complementary', { name: 'Academic categories' });
    await expect(explorerRail).toBeVisible({ timeout: 15_000 });
    const explorerOverflow = await explorerRail.evaluate((node) => getComputedStyle(node).overflowX);
    expect(explorerOverflow).toMatch(/auto|scroll|overlay/);
    const search = page.locator('#classes-title');
    await expect(search).toBeVisible();
  });

  test('Style 3 hobby rail still filters on a phone', async ({ page }) => {
    await openClasses(page, '/#classes/style3');
    await page.getByRole('button', { name: 'Dance', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Dance', exact: true })).toHaveAttribute('aria-pressed', 'true');
  });
});
