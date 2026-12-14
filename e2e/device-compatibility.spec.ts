import { expect, test, type Page } from '@playwright/test';

/**
 * Android/iOS web compatibility matrix.
 *
 * These are the device-class contracts the React shell must keep:
 *
 * 1. No horizontal page overflow at the exact widths BookOurSpace targets,
 *    from a 320px Android phone to a 1920px desktop.
 * 2. Pointer targets are at least 24x24 CSS px (WCAG 2.2 SC 2.5.8). Icon-only
 *    header and rail controls are the ones that regress silently.
 * 3. Form controls render at 16px or more on phones and touch pointers. iOS
 *    Safari zooms the page whenever a focused control is smaller, which pans
 *    the layout sideways and strands the user mid-form.
 * 4. Content wider than the viewport lives in a horizontally scrollable
 *    ancestor, so nothing is clipped and unreachable.
 *
 * Browser emulation only: this proves engine rendering, not physical-device
 * behavior. See docs/release/BOOKOURSPACE_ALL_DEVICE_COMPATIBILITY_REPORT.md.
 */

const MATRIX = [
  { name: '320x568', width: 320, height: 568 },
  { name: '360x800', width: 360, height: 800 },
  { name: '375x812', width: 375, height: 812 },
  { name: '390x844', width: 390, height: 844 },
  { name: '430x932', width: 430, height: 932 },
  { name: '768x1024', width: 768, height: 1024 },
  { name: '1024x768', width: 1024, height: 768 },
  { name: '1280x800', width: 1280, height: 800 },
  { name: '1366x768', width: 1366, height: 768 },
  { name: '1440x900', width: 1440, height: 900 },
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: '3840x2160', width: 3840, height: 2160 },
  { name: '3840x2160', width: 3840, height: 2160 },
];

const MODULES: Array<{ route: string; section: string; loading?: string }> = [
  { route: '#pg', section: 'pg_hostels', loading: 'Loading PGs…' },
  { route: '#classes', section: 'classes', loading: 'Loading classes…' },
  { route: '#venues', section: 'venues' },
  { route: '#services', section: 'services', loading: 'Loading services…' },
  { route: '#stays', section: 'hotel_stay', loading: 'Loading stays…' },
  { route: '#movies', section: 'movies' },
];

async function boot(page: Page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#root > *', { state: 'attached', timeout: 30_000 });
  // A cold document can show the first-run welcome gate even with the stored
  // Guest choice (for example after a reload race). Dismiss it explicitly so
  // every viewport starts from the hub rather than a modal.
  const guest = page.getByRole('button', { name: 'Explore Spaces as Guest', exact: true });
  if (await guest.isVisible().catch(() => false)) await guest.click();
  await expect(page.getByRole('button', { name: 'Open All Sections & Quick Menu' }))
    .toBeVisible({ timeout: 30_000 });
}

async function openModule(page: Page, module: (typeof MODULES)[number]) {
  // Each module is a dedicated routed page. Once a module opens, the hub's
  // in-page module tabs are intentionally replaced by that module's chrome, so
  // navigate through the same hash the app's router uses instead of assuming
  // the hub tab still exists. Tab switching itself is covered by
  // module-routing.spec.ts.
  await page.evaluate((hash) => { window.location.hash = hash; }, module.route);
  const section = page.locator(`section[aria-label="${module.section} section"]`);
  await expect(section).toBeVisible({ timeout: 30_000 });
  if (module.loading) {
    await expect(section.getByRole('status').filter({ hasText: module.loading })).toHaveCount(0);
  }
  await expect
    .poll(async () => (await page.locator('body').innerText()).trim().length, { timeout: 20_000 })
    .toBeGreaterThan(80);
}

test.describe('device compatibility matrix', () => {
  test('no module overflows horizontally from 320px to 3840px', async ({ page }) => {
    test.setTimeout(240_000);
    await boot(page);
    for (const viewport of MATRIX) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      const measure = async (surface: string) => {
        const size = await page.evaluate(() => ({
          viewport: document.documentElement.clientWidth,
          document: document.documentElement.scrollWidth,
        }));
        expect(
          size.document,
          `${surface} at ${viewport.name} scrolled to ${size.document}px inside a ${size.viewport}px viewport`,
        ).toBeLessThanOrEqual(size.viewport + 2);
      };
      await measure('home');
      for (const module of MODULES) {
        await openModule(page, module);
        await measure(module.route);
      }
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('button', { name: 'Open All Sections & Quick Menu' }))
        .toBeVisible({ timeout: 30_000 });
    }
  });

  test('icon-only controls meet the 24x24 minimum at phone, tablet and desktop widths', async ({ page }) => {
    test.setTimeout(180_000);
    for (const viewport of MATRIX.filter((entry) => [320, 390, 768, 1440].includes(entry.width))) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await boot(page);
      const surfaces: Array<{ name: string; open?: () => Promise<void> }> = [
        { name: 'home' },
        { name: '#pg', open: () => openModule(page, MODULES[0]!) },
        { name: '#venues', open: () => openModule(page, MODULES[2]!) },
      ];
      for (const surface of surfaces) {
        if (surface.open) await surface.open();
        const undersized = await page.evaluate(() => {
          const visible = (element: Element) => {
            const rect = element.getBoundingClientRect();
            const style = window.getComputedStyle(element);
            return (
              rect.width > 0 &&
              rect.height > 0 &&
              style.visibility !== 'hidden' &&
              style.display !== 'none' &&
              Number(style.opacity) > 0
            );
          };
          return Array.from(document.querySelectorAll<HTMLElement>('button, [role="button"]'))
            .filter(visible)
            .filter((element) => {
              const name = (element.getAttribute('aria-label') || element.getAttribute('title') || '').trim();
              const text = element.innerText.replace(/\s+/g, ' ').trim();
              // Icon-only controls: a name with no readable glyph text.
              return name.length > 0 && text.length === 0;
            })
            .map((element) => {
              const rect = element.getBoundingClientRect();
              return {
                name: (element.getAttribute('aria-label') || element.getAttribute('title') || '').slice(0, 60),
                width: Math.round(rect.width),
                height: Math.round(rect.height),
              };
            })
            .filter((target) => target.width < 24 || target.height < 24);
        });
        expect(
          undersized,
          `${surface.name} at ${viewport.name} has icon-only targets under 24x24: ${JSON.stringify(undersized)}`,
        ).toHaveLength(0);
      }
    }
  });

  test('form controls use at least 16px text so iOS never auto-zooms a field', async ({ page }) => {
    test.setTimeout(120_000);
    for (const viewport of MATRIX.filter((entry) => entry.width <= 767)) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await boot(page);
      const controls: Array<{ name: string; value?: () => Promise<void> }> = [
        { name: 'home' },
        { name: '#pg', value: () => openModule(page, MODULES[0]!) },
        { name: '#venues', value: () => openModule(page, MODULES[2]!) },
      ];
      for (const surface of controls) {
        if (surface.value) await surface.value();
        const small = await page.evaluate(() => {
          const visible = (element: Element) => {
            const rect = element.getBoundingClientRect();
            const style = window.getComputedStyle(element);
            return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden';
          };
          return Array.from(
            document.querySelectorAll<HTMLInputElement>('input, select, textarea'),
          )
            .filter(visible)
            .filter((element) => !['hidden', 'checkbox', 'radio', 'range', 'color', 'file'].includes(element.type))
            .map((element) => ({
              name: (
                element.getAttribute('aria-label') ||
                element.getAttribute('placeholder') ||
                element.name ||
                element.tagName
              ).slice(0, 50),
              fontSize: Number.parseFloat(window.getComputedStyle(element).fontSize),
            }))
            .filter((control) => control.fontSize < 16);
        });
        expect(
          small,
          `${surface.name} at ${viewport.name} has sub-16px form text: ${JSON.stringify(small)}`,
        ).toHaveLength(0);
      }
    }
  });

  test('content wider than the viewport stays inside a scrollable region', async ({ page }) => {
    test.setTimeout(180_000);
    for (const viewport of MATRIX.filter((entry) => [320, 390, 768].includes(entry.width))) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await boot(page);
      for (const module of MODULES) {
        await openModule(page, module);
        const stranded = await page.evaluate(() => {
          const viewportWidth = document.documentElement.clientWidth;
          const visible = (element: Element) => {
            const rect = element.getBoundingClientRect();
            const style = window.getComputedStyle(element);
            return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden';
          };
          const hasScrollableAncestor = (element: Element) => {
            let node = element.parentElement;
            while (node) {
              const style = window.getComputedStyle(node);
              const scrollsX = style.overflowX === 'auto' || style.overflowX === 'scroll';
              if (scrollsX && node.scrollWidth > node.clientWidth + 1) return true;
              node = node.parentElement;
            }
            return false;
          };
          return Array.from(document.querySelectorAll<HTMLElement>('button, a[href]'))
            .filter(visible)
            .filter((element) => element.getBoundingClientRect().right > viewportWidth + 2)
            .filter((element) => !hasScrollableAncestor(element))
            .map((element) => {
              const rect = element.getBoundingClientRect();
              const label = (
                element.getAttribute('aria-label') ||
                element.innerText ||
                element.tagName
              ).replace(/\s+/g, ' ').trim().slice(0, 50);
              return `${label} [right ${Math.round(rect.right)} / ${viewportWidth}]`;
            });
        });
        expect(
          stranded,
          `${module.route} at ${viewport.name} clips controls outside any scrollable region: ${stranded.join(' | ')}`,
        ).toHaveLength(0);
      }
    }
  });
});

test('brand row and header actions never overlap on phone widths', async ({ page }) => {
  for (const width of [320, 360, 390, 412, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await boot(page);
    const geometry = await page.evaluate(() => {
      const row = document.querySelector('.bos-brand-actions-row');
      const actions = document.querySelector('.bos-header-actions');
      if (!row || !actions) return null;
      const logo = row.firstElementChild as HTMLElement | null;
      if (!logo) return null;
      const a = logo.getBoundingClientRect();
      const b = actions.getBoundingClientRect();
      return {
        overlap: Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)),
        actionsScrollable: actions.scrollWidth > actions.clientWidth + 2,
        pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    expect(geometry, `header geometry at ${width}px`).not.toBeNull();
    expect(geometry!.overlap, `header overlap at ${width}px`).toBeLessThanOrEqual(1);
    expect(geometry!.pageOverflow, `page overflow at ${width}px`).toBeLessThanOrEqual(2);
  }
});
