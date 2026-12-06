import { expect, test, type Page } from '@playwright/test';

/**
 * Rendered accessibility assertions.
 *
 * These run in a real Chromium against the running app, so they prove what the
 * accessibility tree exposes (computed names, dialog roles, focus movement)
 * rather than what a source file happens to contain.
 */

async function bootApp(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#root > *', { state: 'attached', timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Open All Sections & Quick Menu' }))
    .toBeVisible({ timeout: 30_000 });
}

/** Returns the markup of every visible control whose computed name is empty. */
function unnamedVisibleControls(page: Page) {
  return page.evaluate(() => {
    const isVisible = (element: HTMLElement) => {
      const rect = element.getBoundingClientRect();
      const style = window.getComputedStyle(element);
      return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden';
    };
    const accessibleName = (element: HTMLElement) => {
      const labelledBy = element.getAttribute('aria-labelledby');
      const fromLabelledBy = labelledBy
        ? labelledBy
            .split(/\s+/)
            .map((id) => document.getElementById(id)?.innerText?.trim() ?? '')
            .join(' ')
        : '';
      return (
        (element.getAttribute('aria-label') ?? '').trim() ||
        fromLabelledBy.trim() ||
        (element.getAttribute('title') ?? '').trim() ||
        // innerText excludes `display:none` text, which is how a control can
        // look labelled in source yet be nameless at a given breakpoint.
        element.innerText.trim()
      );
    };
    return Array.from(document.querySelectorAll<HTMLElement>('button, a[href], [role="button"]'))
      .filter(isVisible)
      .filter((element) => accessibleName(element).length === 0)
      .map((element) => element.outerHTML.replace(/\s+/g, ' ').slice(0, 120));
  });
}

test.describe('rendered accessible names', () => {
  test('site search controls are addressable by their computed names', async ({ page }) => {
    await bootApp(page);
    const search = page.locator('#bos-site-search');
    await expect(search).toBeVisible();

    await expect(page.getByRole('banner').getByRole('button', { name: 'Search by voice', exact: true }))
      .toBeVisible();

    // The clear control only exists while there is something to clear.
    await expect(page.getByRole('button', { name: 'Clear search', exact: true })).toHaveCount(0);
    await search.fill('PG in Mumbai');
    const clear = page.getByRole('button', { name: 'Clear search', exact: true });
    await expect(clear).toHaveCount(1);
    await clear.click();
    await expect(search).toHaveValue('');
  });

  test('no visible control on the home surface is left without a name', async ({ page }) => {
    await bootApp(page);
    const unnamed = await unnamedVisibleControls(page);
    expect(unnamed, `unnamed visible controls: ${unnamed.join(' | ')}`).toHaveLength(0);
  });

  test('searching and opening the quick menu adds no unnamed controls', async ({ page }) => {
    await bootApp(page);
    await page.locator('#bos-site-search').fill('PG in Mumbai');
    await page.getByTitle('Open All Sections & Quick Menu').click();
    await expect(page.locator('#bos-mobile-menu')).toBeVisible();
    const unnamed = await unnamedVisibleControls(page);
    expect(unnamed, `unnamed visible controls: ${unnamed.join(' | ')}`).toHaveLength(0);
    await page.getByRole('button', { name: 'Close menu', exact: true }).click();
    await expect(page.locator('#bos-mobile-menu')).toHaveCount(0);
  });
});

test.describe('dialog behaviour', () => {
  test('voice search is a modal dialog with a stable toggle and Escape-to-close', async ({ page }) => {
    await bootApp(page);
    const trigger = page.getByRole('banner').getByRole('button', { name: 'Search by voice', exact: true });
    await trigger.focus();
    await trigger.click();

    const dialog = page.locator('[role="dialog"][aria-modal="true"]');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('aria-labelledby', 'voice-search-title');
    await expect(dialog.locator('#voice-search-title')).not.toBeEmpty();

    // Focus moves into the dialog on open.
    await expect
      .poll(async () => dialog.evaluate((element) => element.contains(document.activeElement)))
      .toBe(true);

    const toggle = dialog.getByRole('button', { name: 'Voice search', exact: true });
    await expect(toggle).toHaveCount(1);
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');

    // Tab cycling never leaves the dialog; Chromium drops focus to body after
    // the last control when there is no trap.
    for (let press = 0; press < 6; press += 1) {
      await page.keyboard.press('Tab');
    }
    await expect
      .poll(async () => dialog.evaluate((element) => element.contains(document.activeElement)))
      .toBe(true);

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test('PG listing detail is a labelled dialog that restores focus on Escape', async ({ page }) => {
    await bootApp(page);
    await page.getByTestId('market-section-pg_hostels').click();
    const card = page.locator('article[aria-label^="PG listing"]').first();
    await expect(card).toBeVisible({ timeout: 30_000 });
    const open = card.getByRole('button', { name: 'View', exact: true });
    await open.focus();
    await open.click();

    const dialog = page.locator('[role="dialog"][aria-modal="true"]');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('aria-labelledby', 'pg-style3-detail-title');
    await expect(dialog.locator('#pg-style3-detail-title')).not.toBeEmpty();
    await expect(dialog.getByRole('button', { name: 'Back to all PGs', exact: true })).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(open).toBeFocused();
  });

  test('live notifications open as a named dialog with a named close control', async ({ page }) => {
    await bootApp(page);
    await page.getByTitle('Open All Sections & Quick Menu').click();
    await page.getByRole('button', { name: 'Notifications', exact: true }).click();

    const dialog = page.getByRole('dialog', { name: 'Live Notifications & Alerts' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Close notifications', exact: true }))
      .toBeVisible();

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });
});
