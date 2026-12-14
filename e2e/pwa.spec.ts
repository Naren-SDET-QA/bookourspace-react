import { expect, test } from '@playwright/test';

/**
 * PWA/installability and safe-cache contract. The service worker must never
 * cache API/auth/payment traffic; it may cache the app shell and hashed assets.
 */
test('PWA manifest, icons, service worker and offline shell are valid', async ({ page, request }) => {
  const manifestResponse = await request.get('/manifest.webmanifest');
  expect(manifestResponse.ok()).toBeTruthy();
  const manifest = await manifestResponse.json();
  expect(manifest.name).toContain('BookOurSpace');
  expect(manifest.start_url).toBeTruthy();
  expect(manifest.display).toBe('standalone');
  expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
  expect(manifest.icons.some((icon: any) => icon.sizes === '512x512')).toBeTruthy();
  for (const icon of manifest.icons) {
    const response = await request.get(String(icon.src));
    expect(response.ok(), String(icon.src)).toBeTruthy();
    expect((response.headers()['content-type'] || '').toLowerCase()).toContain('image/');
  }

  await page.goto('/', { waitUntil: 'load' });
  const registration = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return null;
    const ready = await navigator.serviceWorker.ready;
    return { scope: ready.scope, active: Boolean(ready.active), controller: Boolean(navigator.serviceWorker.controller) };
  });
  expect(registration).not.toBeNull();
  expect(registration!.active).toBe(true);

  // The worker must not intercept API traffic. Verify source-level exclusions
  // and a live API response while the worker is active.
  const sw = await (await request.get('/sw.js')).text();
  expect(sw).toContain("url.pathname.startsWith('/api/')");
  expect(sw).not.toContain('SUPABASE_SECRET_KEY');
  expect(sw).not.toMatch(/localStorage|indexedDB|sessionStorage/);
  const health = await request.get('/api/health');
  expect([200, 503]).toContain(health.status());

  // A controlled reload installs the worker; an offline navigation must fall
  // back to the cached app shell, while API traffic must not be served offline.
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await page.context().setOffline(true);
  try {
    const offline = await page.goto('/', { waitUntil: 'domcontentloaded' });
    expect(offline?.ok()).toBeTruthy();
    await expect(page.locator('body')).toContainText('BookOurSpace');
    const apiOffline = await page.evaluate(async () => {
      try { await fetch('/api/health', { cache: 'no-store' }); return 'unexpected-success'; }
      catch { return 'rejected'; }
    });
    expect(apiOffline).toBe('rejected');
  } finally {
    await page.context().setOffline(false);
  }
});
