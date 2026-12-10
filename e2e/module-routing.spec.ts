import { expect, test, type Page } from '@playwright/test';

const MODULES: Array<{ hash: string; section: string; loading?: string }> = [
  { hash: '#pg', section: 'pg_hostels', loading: 'Loading PGs…' },
  { hash: '#classes', section: 'classes', loading: 'Loading classes…' },
  { hash: '#venues', section: 'venues' },
  { hash: '#services', section: 'services', loading: 'Loading services…' },
  { hash: '#stays', section: 'hotel_stay', loading: 'Loading stays…' },
  { hash: '#movies', section: 'movies' },
];

async function bootApp(page: Page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#root > *', { state: 'attached', timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Open All Sections & Quick Menu' }))
    .toBeVisible({ timeout: 30_000 });
}

async function waitForModule(page: Page, _hash: string, section: string, loading?: string) {
  const region = page.locator(`section[aria-label="${section} section"]`);
  await expect(region).toBeVisible({ timeout: 20_000 });
  if (section === 'movies') {
    await expect(page.getByRole('heading', { name: /Movies & showtimes/i }).first()).toBeVisible({ timeout: 20_000 });
  }
  if (loading) {
    await expect(region.getByRole('status').filter({ hasText: loading })).toHaveCount(0);
  }
}

function columnCount(value: string): number {
  return value.split(' ').filter(Boolean).length;
}

function visibleHomeBack(page: Page) {
  return page.getByRole('button', { name: 'Back to Home' }).locator('visible=true');
}

async function clickHomeBack(page: Page) {
  await visibleHomeBack(page).first().click();
}

test.describe('marketplace module routing isolation', () => {
  test('direct URLs open each module and never mix PG with Movies', async ({ page }) => {
    await bootApp(page);
    for (const module of MODULES) {
      await page.evaluate((hash) => { window.location.hash = hash; }, module.hash);
      await expect.poll(async () => page.evaluate(() => window.location.hash)).toBe(module.hash);
      await waitForModule(page, module.hash, module.section, module.loading);
      if (module.hash === '#pg') {
        await expect(page.getByRole('heading', { name: /Movies & showtimes/i })).toHaveCount(0);
      }
      if (module.hash === '#movies') {
        await expect(page.locator('section[aria-label="pg_hostels section"]')).toHaveCount(0);
      }
    }
  });

  test('tab clicks pin the module hash and a hard refresh returns to the hub', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await bootApp(page);
    const header = page.getByTestId('universal-marketplace-header');
    for (const module of MODULES) {
      if (await visibleHomeBack(page).first().isVisible().catch(() => false)) await clickHomeBack(page);
      await header.getByTestId(`market-section-${module.section}`).click();
      await expect.poll(async () => page.evaluate(() => window.location.hash)).toBe(module.hash);
      await waitForModule(page, module.hash, module.section, module.loading);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('button', { name: 'Open All Sections & Quick Menu' })).toBeVisible({ timeout: 30_000 });
      await expect.poll(async () => page.evaluate(() => window.location.hash)).toBe('');
      await expect(page.locator(`section[aria-label="${module.section} section"]`)).toHaveCount(0);
    }
  });

  test('PG in-app Back returns to the hub and never opens Movies', async ({ page }) => {
    await bootApp(page);
    await page.evaluate(() => { window.location.hash = '#movies'; });
    await waitForModule(page, '#movies', 'movies');
    await clickHomeBack(page);
    await page.getByTestId('universal-marketplace-header').getByTestId('market-section-pg_hostels').click();
    await expect.poll(async () => page.evaluate(() => window.location.hash)).toBe('#pg');
    await waitForModule(page, '#pg', 'pg_hostels', 'Loading PGs…');
    await clickHomeBack(page);
    await expect.poll(async () => page.evaluate(() => window.location.hash)).not.toBe('#movies');
    await expect.poll(async () => page.evaluate(() => window.location.hash)).not.toBe('#pg');
    await expect(page.getByRole('heading', { name: /Movies & showtimes/i })).toHaveCount(0);
    await expect(page.locator('section[aria-label="pg_hostels section"]')).toHaveCount(0);
  });

  test('nested PG detail returns to PG, and browser Back keeps module isolation', async ({ page }) => {
    await bootApp(page);
    await page.evaluate(() => { window.location.hash = '#pg/pg/nested-isolation'; });
    await expect.poll(async () => page.evaluate(() => window.location.hash)).toBe('#pg/pg/nested-isolation');
    await expect(page.locator('section[aria-label="pg_hostels section"]')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('heading', { name: /Movies & showtimes/i })).toHaveCount(0);
    await page.evaluate(() => { window.location.hash = '#pg'; });
    await expect.poll(async () => page.evaluate(() => window.location.hash)).toBe('#pg');
    await page.evaluate(() => { window.location.hash = '#classes'; });
    await expect.poll(async () => page.evaluate(() => window.location.hash)).toBe('#classes');
    await page.goBack();
    await expect.poll(async () => page.evaluate(() => window.location.hash)).toBe('#pg');
    await expect(page.locator('section[aria-label="pg_hostels section"]')).toBeVisible();
    await expect(page.getByRole('heading', { name: /Movies & showtimes/i })).toHaveCount(0);
  });

  test('every module sub-hash stays on its parent and Back does not open Movies', async ({ page }) => {
    const cases: Array<{ hash: string; expectHash?: string; section: string; loading?: string; hasBack: boolean }> = [
      { hash: '#pg/style3', section: 'pg_hostels', loading: 'Loading PGs…', hasBack: true },
      { hash: '#classes/style3', expectHash: '#classes/style5', section: 'classes', loading: 'Loading classes…', hasBack: true },
      { hash: '#venues/agenda', section: 'venues', hasBack: true },
      { hash: '#services/triangle', expectHash: '#services', section: 'services', loading: 'Loading services…', hasBack: true },
      { hash: '#stays/airbnb', section: 'hotel_stay', loading: 'Loading stays…', hasBack: true },
      { hash: '#movies/style2', section: 'movies', hasBack: true },
    ];
    await bootApp(page);
    for (const item of cases) {
      await page.evaluate((hash) => { window.location.hash = hash; }, item.hash);
      await expect.poll(async () => page.evaluate(() => window.location.hash)).toBe(item.expectHash ?? item.hash);
      await waitForModule(page, item.hash, item.section, item.loading);
      await expect(page.evaluate(() => window.location.hash)).resolves.not.toContain('cinema');
      if (!item.hasBack) continue;
      await clickHomeBack(page);
      await expect.poll(async () => page.evaluate(() => window.location.hash)).not.toBe('#movies');
      const nested = (item.expectHash ?? item.hash).replace(/^#/, '').split('/')[1];
      if (nested && item.section !== 'classes') {
        await expect.poll(async () => page.evaluate(() => window.location.hash)).not.toContain(nested);
      }
      if (item.section !== 'movies') {
        await expect(page.getByRole('heading', { name: /Movies & showtimes/i })).toHaveCount(0);
      }
    }
  });

  test('module pages replace Home and show a named Home back', async ({ page }) => {
    for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }] as const) {
      await page.setViewportSize(viewport);
      await bootApp(page);
      for (const module of MODULES) {
        await page.evaluate((hash) => { window.location.hash = hash; }, module.hash);
        await waitForModule(page, module.hash, module.section, module.loading);
        await expect(page.locator('section[aria-label$=" section"]')).toHaveCount(1);
        if (module.section !== 'classes') {
          await expect(page.getByTestId('universal-marketplace-header').getByRole('button', { name: 'Back to Home' })).toHaveCount(1);
        }
        await expect(visibleHomeBack(page).first()).toBeVisible();
        if (module.section !== 'classes') {
          await expect(visibleHomeBack(page).first()).toContainText('Home');
        }
        if (module.section === 'classes') {
          await expect(page.getByTestId('classes-style5-nav')).toBeVisible();
        } else {
          await expect(page.getByTestId('bos-global-bottom-nav')).toBeVisible();
        }
      }
    }
  });

  test('venue row opens a detail URL and browser Back returns to Venues', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await bootApp(page);
    await page.evaluate(() => { window.location.hash = '#venues'; });
    await waitForModule(page, '#venues', 'venues');
    const row = page.getByRole('button', { name: /View and book /i }).first();
    test.skip(!await row.count(), 'No venue listings in this environment');
    await row.click();
    await expect.poll(async () => page.evaluate(() => window.location.hash)).toMatch(/^#venue-/);
    await expect(page.locator('section[aria-label="venues section"]')).toBeVisible();
    await page.goBack();
    await expect.poll(async () => page.evaluate(() => window.location.hash)).toBe('#venues');
    await waitForModule(page, '#venues', 'venues');
  });

  test('mobile module cards are 3 per row; desktop stays 6 per row', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await bootApp(page);
    const tablist = page.getByRole('tablist', { name: 'Marketplace modules' }).first();
    await expect(tablist).toBeVisible();
    const mobileCols = await tablist.evaluate((el) => getComputedStyle(el).gridTemplateColumns);
    expect(columnCount(mobileCols), `mobile columns: ${mobileCols}`).toBe(3);

    const pg = await page.getByTestId('market-section-pg_hostels').first().boundingBox();
    const movies = await page.getByTestId('market-section-movies').first().boundingBox();
    expect(pg && movies).toBeTruthy();
    expect(movies!.y).toBeGreaterThan(pg!.y + 8);

    await page.setViewportSize({ width: 1280, height: 800 });
    await expect.poll(async () => tablist.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').filter(Boolean).length)).toBe(6);
  });
});
