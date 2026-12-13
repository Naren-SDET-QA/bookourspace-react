import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test('Classes image layout renders at the target responsive widths', async ({ page }) => {
  // The optimized Guest Home intentionally defers module imagery. Classes has
  // deterministic fixture cards, so use it to cover the SafeImage surfaces.
  await page.route('https://images.unsplash.com/**', (route) => route.fulfill({
    status: 200,
    contentType: 'image/svg+xml',
    body: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><rect width="2" height="2" fill="#64748b"/></svg>'),
  }));
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    if (width === 320) {
      await page.goto('/#classes', { waitUntil: 'domcontentloaded' });
      // The production-like harness starts from the stored Guest choice, so the
      // Classes page mounts directly. Wait for the module itself rather than a
      // Google button that the immersive Classes chrome intentionally omits.
      await expect(page.locator('section[aria-label="classes section"]')).toBeVisible({ timeout: 30_000 });
      await page.waitForFunction(() => !document.body.innerText.includes('Self-Healing Modular Engine'), null, { timeout: 30_000 });
    }
    await expect(page.locator('img[data-safe-image]').first()).toHaveAttribute('data-image-state', 'loaded');
    const rendered = await page.locator('img[data-safe-image]').count();
    expect(rendered).toBeGreaterThan(0);
    if (width === 390 || width === 1440) {
      await page.screenshot({ path: `/tmp/bookourspace-image-home-${width}.png`, fullPage: false });
    }
  }
});

test('a failed remote photo renders its local module fallback without retrying the photo', async ({ page }) => {
  test.skip(process.env.BOS_E2E_AI_STUDIO === '1', 'demo fixtures are disabled in the AI Studio preview harness');
  let failedSourceRequests = 0;
  await page.route('https://images.unsplash.com/photo-safe-image-intentionally-missing**', async (route) => {
    failedSourceRequests += 1;
    await route.fulfill({ status: 404, contentType: 'text/plain', body: 'test image missing' });
  });
  await page.goto('/#classes', { waitUntil: 'domcontentloaded' });
  const proof = page.locator('img[data-safe-image]').first();
  await expect(proof).toBeVisible();
  await proof.evaluate((image: HTMLImageElement) => {
    image.removeAttribute('srcset');
    image.src = 'https://images.unsplash.com/photo-safe-image-intentionally-missing?auto=format&fit=crop&w=640&q=80';
  });
  await expect(proof).toHaveAttribute('src', /\/assets\/fallbacks\/[a-z-]+\.webp$/);
  await expect(proof).toHaveAttribute('data-image-state', 'loaded');
  expect(await proof.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  expect(failedSourceRequests).toBe(1);
});

test('visible module imagery is loaded on phone and desktop without demo-host requests', async ({ page }) => {
  test.skip(process.env.BOS_E2E_AI_STUDIO === '1', 'the AI Studio preview harness serves real, possibly empty inventory');
  // Use a real raster fixture. A 1x1 synthetic SVG/PNG combined with `srcset`
  // can report complete=true with naturalWidth 0 in Chromium, which would make
  // the decode assertion meaningless.
  const imageFixture = readFileSync(new URL('../public/assets/fallbacks/services.webp', import.meta.url));
  await page.route('https://images.unsplash.com/**', (route) => route.fulfill({
    status: 200,
    contentType: 'image/webp',
    body: imageFixture,
  }));
  const imageRequests: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'image') imageRequests.push(request.url());
  });
  const MODULE_SECTION: Record<string, string> = {
    '#pg': 'pg_hostels',
    '#classes': 'classes',
    '#venues': 'venues',
    '#services': 'services',
    '#stays': 'hotel_stay',
    // Movies discovery renders showtime text, not SafeImage media; its media
    // contract is covered by the movies-specific suite.
  };
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of Object.keys(MODULE_SECTION)) {
      // Route in-app from the hub: a direct module hash is treated as a hard
      // refresh and can be cleared by the app (or a Vite reload).
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: 'Open All Sections & Quick Menu' }).waitFor({ timeout: 30_000 });
      await page.evaluate((hash) => { window.location.hash = hash.replace('#', ''); }, route);
      const sectionLabel = `${MODULE_SECTION[route]} section`;
      const moduleSection = page.locator(`section[aria-label="${sectionLabel}"]`);
      await expect(moduleSection).toBeVisible({ timeout: 30_000 });
      // Inventory is data-dependent (for example a date-filtered stay feed can
      // legitimately be empty). Wait for either imagery or an explicit empty
      // state, and do not invent an image assertion for an empty module.
      await expect.poll(async () => {
        if ((await moduleSection.locator('img[data-safe-image]').count()) > 0) return true;
        return /no\s+(exact\s+matches|stays|listings|pgs|showtimes)|0\s+places/i.test(await moduleSection.innerText());
      }, { timeout: 20_000 }).toBe(true);
      if ((await moduleSection.locator('img[data-safe-image]').count()) === 0) {
        await expect(moduleSection).toContainText(/no\s+(exact\s+matches|stays|listings|pgs|showtimes)|0\s+places/i);
        continue;
      }
      const visibleImageState = () => moduleSection.locator('img[data-safe-image]').evaluateAll((images) => (images as HTMLImageElement[])
        .filter((image) => {
          const bounds = image.getBoundingClientRect();
          const intersectsViewport = bounds.width > 0
            && bounds.height > 0
            && bounds.bottom > 0
            && bounds.top < window.innerHeight
            && bounds.right > 0
            && bounds.left < window.innerWidth;
          if (!intersectsViewport) return false;
          // Exclude images clipped outside a horizontal rail or a hidden pane:
          // they intentionally load only when the reader scrolls to them.
          let node = image.parentElement;
          while (node) {
            const style = window.getComputedStyle(node);
            if (/(auto|scroll|hidden)/.test(`${style.overflow} ${style.overflowX} ${style.overflowY}`)) {
              const clip = node.getBoundingClientRect();
              if (clip.width > 0 && clip.height > 0
                && (bounds.bottom <= clip.top || bounds.top >= clip.bottom
                  || bounds.right <= clip.left || bounds.left >= clip.right)) {
                return false;
              }
            }
            node = node.parentElement;
          }
          return true;
        })
        .map((image) => ({
          loaded: image.complete && image.naturalWidth > 0,
          complete: image.complete,
          naturalWidth: image.naturalWidth,
          source: image.currentSrc || image.src,
        })));
      // Lazy images that have not started loading are legitimate; only a decode
      // that finished with zero intrinsic width is a broken image (the SafeImage
      // component should have replaced it with a local fallback). Poll until at
      // least one visible image decoded, then report the exact failures.
      let visibleImages: Array<{ loaded: boolean; complete: boolean; naturalWidth: number; source: string }> = [];
      const deadline = Date.now() + 15_000;
      while (Date.now() < deadline) {
        visibleImages = await visibleImageState();
        const failed = visibleImages.filter((image) => image.complete && image.naturalWidth === 0);
        if (visibleImages.some((image) => image.loaded) && failed.length === 0) break;
        await page.waitForTimeout(250);
      }
      const broken = visibleImages.filter((image) => image.complete && image.naturalWidth === 0);
      expect(broken, `${route} at ${width}px has broken visible images: ${JSON.stringify(broken)}`).toHaveLength(0);
      expect(
        visibleImages.some((image) => image.loaded),
        `${route} rendered no decoded visible image at ${width}px`,
      ).toBe(true);
    }
  }
  expect(imageRequests.filter((url) => /images\.example\.com|cdn\.example\.test|media\.example\.test/i.test(url))).toHaveLength(0);
});

test('Google AI Studio-style preview signs real venue media in the Halls shell', async ({ page }) => {
  await page.route('https://images.unsplash.com/**', (route) => route.fulfill({
    status: 200,
    contentType: 'image/svg+xml',
    body: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><rect width="2" height="2" fill="#64748b"/></svg>'),
  }));
  let signedRequests = 0;
  await page.route('https://e2eprojectref00001.supabase.co/storage/v1/object/sign/**', async (route) => {
    signedRequests += 1;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ signedURL: '/assets/fallbacks/venues.svg' }),
    });
  });
  await page.route('https://e2eprojectref00001.supabase.co/rest/v1/media_assets**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: '[]',
  }));
  await page.route('**/api/marketplace/listings', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      source: 'postgresql',
      listings: [{
        id: 'ai-studio-venue-1',
        title: 'AI Studio venue media check',
        categoryId: 'venue-marriage',
        subcategory: 'Function Hall',
        entityType: 'venue',
        price: 25000,
        priceUnit: 'event',
        providerName: 'Verified venue owner',
        createdAt: '2026-11-10',
        attributes: {
          images: ['storage://bos-public-media/owner/listing/ai-studio-venue.webp'],
          location: { city: 'Hyderabad', area: 'Banjara Hills' },
        },
      }],
    }),
  }));
  await page.addInitScript(() => {
    window.localStorage.setItem('bos_section_style_prefs_v1', JSON.stringify({ venues: 'agenda' }));
  });
  // Open the hub first, then route in-app. A direct module hash is treated as a
  // hard refresh by design (and a Vite reload during boot can clear it), which
  // would land on the hub before the media assertion runs.
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Open All Sections & Quick Menu' }).waitFor({ timeout: 30_000 });
  await page.evaluate(() => { window.location.hash = 'venues'; });
  // Function Hall opens on the card-focused Style 3 by default; the agenda
  // presentation is no longer the default landing surface.
  await expect(page.getByRole('heading', { name: /Function Halls?/i }).first()).toBeVisible({ timeout: 30_000 });
  const venueImages = page.locator('section[aria-label="venues section"] img[data-safe-image]');
  await expect(venueImages.first()).toBeVisible();
  await venueImages.first().scrollIntoViewIfNeeded();
  expect(signedRequests, 'AI Studio preview must request a signed Storage URL').toBeGreaterThan(0);
  const authorizedImage = page.locator('img[data-image-source-status="authorized-media"]').first();
  await expect(authorizedImage).toBeVisible();
  await expect(authorizedImage).toHaveAttribute('src', /\/assets\/fallbacks\/venues\.svg$/);

  const signedRequestsBeforeReload = signedRequests;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Open All Sections & Quick Menu' }).waitFor({ timeout: 30_000 });
  // A hard refresh intentionally returns to the hub; re-enter Function Hall.
  await page.evaluate(() => { window.location.hash = 'venues'; });
  await expect(page.getByRole('heading', { name: /Function Halls?/i }).first()).toBeVisible({ timeout: 30_000 });
  const reloadedAuthorizedImage = page.locator('img[data-image-source-status="authorized-media"]').first();
  await expect(reloadedAuthorizedImage).toBeVisible({ timeout: 30_000 });
  await reloadedAuthorizedImage.scrollIntoViewIfNeeded();
  await expect.poll(() => signedRequests, {
    message: 'AI Studio preview must re-authorize stored media after a reload',
    timeout: 10_000,
  }).toBeGreaterThan(signedRequestsBeforeReload);
  await expect(reloadedAuthorizedImage).toHaveAttribute('src', /\/assets\/fallbacks\/venues\.svg$/);
});

test('AI Studio preview decodes a re-signed Storage photo at natural size', async ({ page }) => {
  test.skip(process.env.BOS_E2E_AI_STUDIO !== '1', 'runs only against the AI Studio preview harness');
  let signedRequests = 0;
  const realPhoto = readFileSync(new URL('../public/assets/aistudio/WhatsApp_Image_2026-10-17_at_7.17.13_PM_64b54ca7.jpeg', import.meta.url));
  await page.route('https://e2eprojectref00001.supabase.co/storage/v1/object/sign/**', async (route) => {
    // POST creates the signed grant; GET fetches the authorized object bytes.
    if (route.request().method() === 'POST') {
      signedRequests += 1;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ signedURL: '/object/sign/mock/ai-studio-real.jpg' }),
      });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'image/jpeg', body: realPhoto });
  });
  await page.route('https://e2eprojectref00001.supabase.co/rest/v1/media_assets**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: '[]',
  }));
  await page.route('**/api/marketplace/listings**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      source: 'postgresql',
      listings: [{
        id: 'ai-studio-venue-real-photo',
        title: 'AI Studio real photo decode',
        categoryId: 'venue-marriage',
        subcategory: 'Function Hall',
        entityType: 'venue',
        price: 25000,
        priceUnit: 'event',
        providerName: 'Verified venue owner',
        createdAt: '2026-11-10',
        attributes: {
          images: ['storage://bos-public-media/owner/listing/ai-studio-real.webp'],
          location: { city: 'Hyderabad', area: 'Banjara Hills' },
        },
      }],
    }),
  }));
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Open All Sections & Quick Menu' }).waitFor({ timeout: 30_000 });
  // Set the hash after the shell is live: a hash present at first paint can be
  // read before the section router subscribes, which leaves the home screen up.
  await page.evaluate(() => {
    window.location.hash = '#venues';
  });
  await expect(page.getByRole('heading', { name: /All Venues & Halls/ })).toBeVisible({ timeout: 30_000 });
  // The venues section is locked to the agenda presentation; the re-signed
  // Storage photo must decode inside those rows.
  await expect(page.getByRole('heading', { name: 'Venue agenda', exact: true })).toBeVisible({ timeout: 30_000 });
  const image = page.locator('section[aria-label="Venues agenda"] img[data-safe-image]').first();
  await image.scrollIntoViewIfNeeded();
  await expect(image).toHaveAttribute('src', /\/storage\/v1\/object\/sign\/mock\/ai-studio-real\.jpg$/);
  await expect(image).toHaveAttribute('data-image-state', 'loaded');
  expect(await image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  expect(signedRequests).toBeGreaterThan(0);
});
