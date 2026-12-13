import { expect, test, type Page } from '@playwright/test';

async function bootServices(page: Page) {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('bos_entry_choice_v1', 'guest');
      localStorage.setItem(
        'bos_privacy_consent_v1',
        JSON.stringify({ choice: 'essential', at: '2026-01-01T00:00:00.000Z' }),
      );
      localStorage.setItem(
        'bos_section_styles_v2',
        JSON.stringify({ pg: 'style3', stay: 'airbnb', services: 'triangle' }),
      );
    } catch {
      /* ignore */
    }
  });
  await page.goto('/#services', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#root > *', { state: 'attached', timeout: 30_000 });
  const welcome = page.getByTestId('bookourspace-welcome');
  if (await welcome.count()) {
    const guest = welcome.getByRole('button', { name: 'Explore Spaces as Guest', exact: true });
    if (await guest.isVisible().catch(() => false)) await guest.click();
  }
  const more = page.getByRole('button', { name: 'More Categories', exact: true });
  if (!(await more.isVisible().catch(() => false))) {
    const servicesTab = page.getByRole('button', { name: 'Services', exact: true }).first();
    if (await servicesTab.isVisible().catch(() => false)) await servicesTab.click();
    await page.evaluate(() => {
      if (!window.location.hash.replace('#', '').startsWith('services')) window.location.hash = 'services';
    });
  }
  await expect(more).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Style 1', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Style 3', exact: true })).toHaveCount(0);
}

async function openServiceSearch(page: Page) {
  const input = page.locator('#triangle-service-search');
  if (await input.isVisible().catch(() => false)) return input;
  await page.getByTestId('services-search-icon').click();
  await expect(input).toBeVisible();
  return input;
}

test.describe('services mobile category rail', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('rail and results scroll independently and keep the selected category in view', async ({ page }) => {
    await bootServices(page);
    await page.getByRole('button', { name: 'More Categories', exact: true }).click();
    const rail = page.getByTestId('services-category-rail');
    const results = page.getByTestId('services-category-results');
    await expect(rail).toBeVisible();
    await expect(results).toBeVisible();
    await expect(page.getByTestId('services-active-category-label')).toHaveText(/Cleaning/i);

    await page.getByRole('button', { name: /Painting & Water proofing/i }).click();
    await expect(page.getByTestId('services-active-category-label')).toHaveText(/Painting/i);
    await expect(page.getByRole('heading', { name: 'PAINTING', exact: true })).toBeVisible();
    const painting = page.locator('[data-category-id="painting"]');
    await expect(painting).toHaveAttribute('aria-current', 'true');
    await expect(page.getByTestId('services-category-accent')).toBeVisible();
    const paintingBox = await painting.boundingBox();
    const railBox = await rail.boundingBox();
    expect(paintingBox && railBox).toBeTruthy();
    expect(paintingBox!.y).toBeGreaterThanOrEqual(railBox!.y - 1);
    expect(paintingBox!.y + paintingBox!.height).toBeLessThanOrEqual(railBox!.y + railBox!.height + 1);

    const resultsTop = await results.evaluate((el) => el.scrollTop);
    await rail.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    expect(await results.evaluate((el) => el.scrollTop)).toBe(resultsTop);

    const railTop = await rail.evaluate((el) => el.scrollTop);
    await results.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    expect(await rail.evaluate((el) => el.scrollTop)).toBe(railTop);
  });

  test('search stays in the device viewport and the page does not swallow rail scroll', async ({ page }) => {
    await bootServices(page);
    const search = await openServiceSearch(page);
    await expect(search).toBeVisible();
    const searchBox = await search.boundingBox();
    expect(searchBox).toBeTruthy();
    expect(searchBox!.y).toBeGreaterThanOrEqual(0);
    expect(searchBox!.y + searchBox!.height).toBeLessThanOrEqual(844);
    expect(searchBox!.x + searchBox!.width).toBeLessThanOrEqual(390);

    await page.getByRole('button', { name: 'More Categories', exact: true }).click();
    const searchAfter = await search.boundingBox();
    expect(searchAfter).toBeTruthy();
    expect(searchAfter!.y).toBeGreaterThanOrEqual(0);
    expect(searchAfter!.y + searchAfter!.height).toBeLessThanOrEqual(844);

    const rail = page.getByTestId('services-category-rail');
    const results = page.getByTestId('services-category-results');
    const pageScroll = await page.evaluate(() => document.scrollingElement?.scrollHeight ?? 0);
    const viewport = await page.evaluate(() => window.innerHeight);
    expect(pageScroll).toBeLessThanOrEqual(viewport + 80);

    const resultsTop = await results.evaluate((el) => el.scrollTop);
    await rail.evaluate((el) => { el.scrollTop = el.scrollHeight; });
    expect(await results.evaluate((el) => el.scrollTop)).toBe(resultsTop);
  });

  test('Search uses the selected category, query, and filters, including empty results', async ({ page }) => {
    await bootServices(page);
    await page.getByRole('button', { name: 'More Categories', exact: true }).click();
    const search = await openServiceSearch(page);
    await search.fill('Bathroom cleaning');
    await expect(page.getByRole('button', { name: /Bathroom cleaning/i })).toBeVisible();

    await search.fill('');
    await page.getByRole('button', { name: 'PEST CONTROL', exact: true }).click();
    const results = page.getByTestId('services-category-results');
    await expect(results.getByRole('button', { name: 'Pest control', exact: true })).toBeVisible();
    await expect(results.getByRole('button', { name: 'Bathroom cleaning', exact: true })).toHaveCount(0);

    await openServiceSearch(page);
    await page.locator('#triangle-service-search').fill('zzzz-no-match');
    await expect(page.getByTestId('services-search-empty')).toBeVisible();

    // The search overlay's own control is "Close search"; closing it returns to
    // the category split (the "More Categories" button belongs to the Services
    // home, not the split).
    await page.getByRole('button', { name: 'Close search', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Categories', exact: true })).toBeVisible();
    await expect(page.getByTestId('services-category-rail')).toBeVisible();
  });
});

test.describe('services device shell uses only the global bottom nav', () => {
  for (const viewport of [
    { name: 'iPhone 14', width: 390, height: 844 },
    { name: 'Android compact', width: 360, height: 800 },
    { name: 'small phone', width: 320, height: 568 },
  ] as const) {
    test(`${viewport.name} has one footer and keeps search, rail, and results on screen`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await bootServices(page);

      const globalNav = page.getByTestId('bos-global-bottom-nav');
      await expect(globalNav).toBeVisible();
      await expect(page.getByRole('navigation', { name: /bottom navigation/i })).toHaveCount(1);
      await expect(page.getByRole('button', { name: 'My Orders', exact: true })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Account', exact: true })).toHaveCount(0);
      // The services split intentionally has no second in-app footer/orders
      // overlay; the single global bottom navigation is the booking entry point.
      await expect(globalNav.getByRole('button', { name: 'My Bookings', exact: true })).toBeVisible();
      await expect(page.getByTestId('human-help-orders')).toHaveCount(0);

      const search = await openServiceSearch(page);
      await expect(search).toBeVisible();

      const measure = async () => page.evaluate(() => {
        const nav = document.querySelector('[data-testid="bos-global-bottom-nav"]') as HTMLElement | null;
        const searchEl = document.querySelector('#triangle-service-search') as HTMLElement | null;
        const shell = document.querySelector('[data-testid="services-triangle-shell"]') as HTMLElement | null;
        const navBox = nav?.getBoundingClientRect();
        const searchBox = searchEl?.getBoundingClientRect();
        const shellBox = shell?.getBoundingClientRect();
        return {
          navTop: navBox?.top ?? 0,
          navBottom: navBox?.bottom ?? 0,
          searchBottom: searchBox?.bottom ?? 0,
          shellBottom: shellBox?.bottom ?? 0,
          viewport: window.innerHeight,
          pageScroll: document.scrollingElement?.scrollHeight ?? 0,
        };
      });

      const layout = await measure();
      expect(layout.searchBottom, 'search sits under the global footer').toBeLessThanOrEqual(layout.navTop + 1);
      expect(layout.shellBottom, 'services shell ends at the global footer').toBeLessThanOrEqual(layout.navTop + 2);
      expect(layout.navBottom).toBeLessThanOrEqual(layout.viewport + 1);
      expect(layout.pageScroll).toBeLessThanOrEqual(layout.viewport + 80);

      await page.getByRole('button', { name: 'More Categories', exact: true }).click();
      const rail = page.getByTestId('services-category-rail');
      const results = page.getByTestId('services-category-results');
      await expect(rail).toBeVisible();
      await expect(results).toBeVisible();

      const split = await page.evaluate(() => {
        const nav = document.querySelector('[data-testid="bos-global-bottom-nav"]')!.getBoundingClientRect();
        const railBox = document.querySelector('[data-testid="services-category-rail"]')!.getBoundingClientRect();
        const resultsBox = document.querySelector('[data-testid="services-category-results"]')!.getBoundingClientRect();
        return {
          navTop: nav.top,
          railBottom: railBox.bottom,
          resultsBottom: resultsBox.bottom,
          railHeight: railBox.height,
          resultsHeight: resultsBox.height,
        };
      });
      expect(split.railBottom).toBeLessThanOrEqual(split.navTop + 2);
      expect(split.resultsBottom).toBeLessThanOrEqual(split.navTop + 2);
      expect(split.railHeight).toBeGreaterThan(80);
      expect(split.resultsHeight).toBeGreaterThan(80);

      // The split is usable with the global footer visible; no separate orders
      // sheet replaces the category workspace.
      const finalLayout = await measure();
      expect(finalLayout.navBottom).toBeLessThanOrEqual(finalLayout.viewport + 1);
      expect(finalLayout.searchBottom, 'search remains above the global footer').toBeLessThanOrEqual(finalLayout.navTop + 1);
    });
  }
});

test.describe('services category pages', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('tapping a category tile opens a Services category page', async ({ page }) => {
    await bootServices(page);
    await page.getByTestId('services-category-tile-painting').click();
    await expect.poll(async () => page.evaluate(() => window.location.hash)).toBe('#services/painting');
    await expect(page.getByTestId('services-categories-split')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Categories', exact: true })).toBeVisible();
    await expect(page.getByTestId('services-active-category-label')).toHaveText(/Painting/i);
    await expect(page.getByRole('button', { name: 'More Categories', exact: true })).toHaveCount(0);

    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect.poll(async () => page.evaluate(() => window.location.hash)).toBe('#services');
    await expect(page.getByRole('button', { name: 'More Categories', exact: true })).toBeVisible();
  });

  test('See All and a service card open the matching category or item page', async ({ page }) => {
    await bootServices(page);
    await page.getByRole('button', { name: 'See All', exact: true }).first().click();
    await expect.poll(async () => page.evaluate(() => window.location.hash)).toMatch(/^#services\/(appliances|handyman|cleaning|painting)$/);
    await expect(page.getByTestId('services-categories-split')).toBeVisible();
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect.poll(async () => page.evaluate(() => window.location.hash)).toBe('#services');

    await page.getByRole('button', { name: 'More Categories', exact: true }).click();
    await expect.poll(async () => page.evaluate(() => window.location.hash)).toBe('#services/cleaning');
    await page.getByRole('button', { name: /Bathroom cleaning/i }).click();
    await expect.poll(async () => page.evaluate(() => window.location.hash)).toBe('#services/cleaning/bathroom-cleaning');
    await expect(page.getByRole('heading', { name: /Bathroom cleaning/i })).toBeVisible();
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect.poll(async () => page.evaluate(() => window.location.hash)).toBe('#services/cleaning');
  });
});

test.describe('services desktop categories still open', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('More Categories keeps a highlighted rail and matching results', async ({ page }) => {
    await bootServices(page);
    await page.getByRole('button', { name: 'More Categories', exact: true }).click();
    await page.getByRole('button', { name: /Appliances & Repair/i }).click();
    await expect(page.locator('[data-category-id="appliances"]')).toHaveAttribute('aria-current', 'true');
    await expect(page.getByRole('heading', { name: 'APPLIANCE REPAIR', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Microwave Repair/i })).toBeVisible();
  });
});
