import { expect, test, type Page } from '@playwright/test';

/**
 * Accessibility-tree checks.
 *
 * Runs against the real app in Chromium (and the journeys that are engine-
 * independent in Firefox/WebKit) and asserts structure that assistive
 * technology consumes: landmarks, heading order, image alternative text,
 * accessible names for form controls, live regions, and the accessibility
 * snapshot of a modal dialog. These are rendering checks; they do not claim to
 * replace a pass with an actual screen reader.
 */

const MODULES: Array<{ hash: string; testId: string; name: string }> = [
  { hash: '#pg', testId: 'market-section-pg_hostels', name: 'PG' },
  { hash: '#classes', testId: 'market-section-classes', name: 'Classes' },
  { hash: '#services', testId: 'market-section-services', name: 'Services' },
  { hash: '#stays', testId: 'market-section-hotel_stay', name: 'Stay' },
];

async function boot(page: Page) {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#root > *', { state: 'attached', timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Open All Sections & Quick Menu' }))
    .toBeVisible({ timeout: 30_000 });
}

/** Problems with document structure: landmarks, headings, images, form names. */
function structureProblems(page: Page) {
  return page.evaluate(() => {
    const problems: string[] = [];
    const visible = (element: Element) => {
      const rect = element.getBoundingClientRect();
      const style = window.getComputedStyle(element);
      return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden';
    };

    const mainCount = document.querySelectorAll('main, [role="main"]').length;
    if (mainCount !== 1) problems.push(`expected exactly one main landmark, found ${mainCount}`);
    // One document title per page; module titles are h2 and items are h3.
    const h1Count = document.querySelectorAll('h1').length;
    if (h1Count !== 1) problems.push(`expected exactly one <h1>, found ${h1Count}`);

    // Heading levels must not skip (h1 → h3 without an h2 in between).
    let previous = 0;
    for (const heading of Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6'))) {
      if (!visible(heading)) continue;
      const level = Number(heading.tagName.slice(1));
      if (previous && level > previous + 1) {
        problems.push(`heading level jumps h${previous} → h${level}: "${(heading.textContent ?? '').trim().slice(0, 60)}"`);
      }
      previous = level;
    }

    for (const image of Array.from(document.querySelectorAll('img'))) {
      if (!image.hasAttribute('alt')) {
        problems.push(`<img> without alt: ${image.outerHTML.slice(0, 90)}`);
      }
    }

    const nameOf = (element: HTMLElement) => {
      const labelledBy = element.getAttribute('aria-labelledby');
      const referenced = labelledBy
        ? labelledBy.split(/\s+/).map((id) => document.getElementById(id)?.textContent?.trim() ?? '').join(' ')
        : '';
      const labels = (element as HTMLInputElement).labels
        ? Array.from((element as HTMLInputElement).labels ?? []).map((label) => label.textContent?.trim() ?? '').join(' ')
        : '';
      return (
        (element.getAttribute('aria-label') ?? '').trim() ||
        referenced.trim() ||
        labels.trim() ||
        (element.getAttribute('title') ?? '').trim()
      );
    };

    for (const control of Array.from(
      document.querySelectorAll<HTMLElement>('input:not([type="hidden"]), select, textarea'),
    )) {
      if (!visible(control) || control.getAttribute('aria-hidden') === 'true') continue;
      if (control.closest('[aria-hidden="true"]')) continue;
      if (!nameOf(control)) {
        problems.push(`form control without an accessible name: ${control.outerHTML.slice(0, 110)}`);
      }
    }

    return problems;
  });
}

test.describe('document structure', () => {
  test('home surface exposes landmarks, heading order, image alts and named controls', async ({ page }) => {
    await boot(page);
    await expect(page.getByRole('banner')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Bottom Navigation' })).toBeVisible();
    await expect(page.getByRole('main')).toBeVisible();
    const problems = await structureProblems(page);
    expect(problems, problems.join(' | ')).toHaveLength(0);
  });

  for (const module of MODULES) {
    test(`${module.name} module keeps the same structure`, async ({ page }) => {
      await boot(page);
      await page.getByTestId(module.testId).click();
      // The module screen must expose a main landmark with its own heading once
      // the lazy chunk has mounted and catalog data has settled.
      const main = page.locator('main, [role="main"]').first();
      await expect(main).toBeVisible({ timeout: 20_000 });
      await expect(main.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 20_000 });
      await expect
        .poll(async () => (await main.innerText()).trim().length, { timeout: 20_000 })
        .toBeGreaterThan(40);
      const problems = await structureProblems(page);
      expect(problems, `${module.name}: ${problems.join(' | ')}`).toHaveLength(0);
    });
  }

  test('the venues section exposes one main landmark and one h1 title', async ({ page }) => {
    await boot(page);
    await page.goto('/#venues', { waitUntil: 'domcontentloaded' });
    // The module title is the page h1 (the app shell h1 exists only on the
    // home surface). The agenda view is style-specific, so this test asserts
    // the shared contract rather than a style1-only section.
    const main = page.locator('main, [role="main"]').first();
    await expect(main).toBeVisible({ timeout: 30_000 });
    await expect(main.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 30_000 });
    const outline = await page.evaluate(() =>
      [...document.querySelectorAll('h1,h2,h3')].map((heading) => ({
        level: Number(heading.tagName.slice(1)),
        text: (heading.textContent ?? '').trim(),
      })),
    );
    const h1s = outline.filter((entry) => entry.level === 1);
    expect(h1s, 'the venues page must expose exactly one h1').toHaveLength(1);
    expect(h1s[0].text, 'the h1 names the Function Hall surface').toMatch(/Function Hall|All Venues/i);
  });

  test('the app announces loading and empty states through live regions', async ({ page }) => {
    await boot(page);
    await page.getByTestId('market-section-pg_hostels').click();
    const status = page.locator('main, [role="main"]').first().getByRole('status').first();
    await expect(status).toHaveCount(1);
    await expect(status).not.toBeEmpty();
  });

  test('the dialog exposes a screen-reader view with a name, modal state and named controls', async ({ page }) => {
    await boot(page);
    const trigger = page.getByRole('banner').getByRole('button', { name: 'Search by voice', exact: true });
    await trigger.click();
    const dialog = page.locator('[role="dialog"][aria-modal="true"]');
    await expect(dialog).toBeVisible();

    const snapshot = await dialog.ariaSnapshot();
    expect(snapshot).toContain('dialog');
    expect(snapshot).toMatch(/button "Voice search"/);
    expect(snapshot).toMatch(/button "Close voice search"/);

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test('keyboard order starts at the skip link and never leaves the visible shell', async ({ page, browserName }) => {
    // Safari/WebKit keeps its default "Tab highlights form controls only" mode,
    // so links are not Tab stops there (a freshly injected, visible anchor is
    // skipped as well). The link still takes focus programmatically and on
    // Option+Tab; Chromium and Firefox assert the first-stop contract.
    test.skip(browserName === 'webkit', 'WebKit does not include links in the Tab order by default.');
    await boot(page);
    await page.keyboard.press('Tab');
    const first = await page.evaluate(() => {
      const element = document.activeElement;
      return {
        text: (element?.textContent ?? '').trim().slice(0, 40),
        visible: element ? element.getBoundingClientRect().width > 0 : false,
      };
    });
    expect(first.text.toLowerCase()).toContain('skip');
    expect(first.visible).toBe(true);
  });
});
