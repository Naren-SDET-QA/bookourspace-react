import { expect, test } from '@playwright/test';

/**
 * Admin section navigation smoke: opens every discovered Admin console section
 * with a server-verified local Admin session. It performs no mutations; deeper
 * action coverage lives in the feature-specific suites.
 */
const SECTIONS = [
  'User Management', 'Payment Management', 'Ad Management', 'Analytics & Performance',
  'Reports & Analytics', 'Theme Management', 'Login & Branding', 'Integrations',
  'Data Management', 'Announcements & Status', 'Business Access', 'Dashboard Overview',
  'Content Management', 'Listings & Venues', 'PGs & Hostels', 'Bookings & Events',
  'Feature Management', 'Audit Logs & Trail', 'Notifications Mgmt', 'App Settings & Audit',
];

test('every Admin console section opens without a page crash', async ({ page, request }) => {
  const session = await request.post('/api/auth/local-dev/session', { data: { role: 'super_admin' } });
  test.skip(session.status() !== 200, 'local-dev Super Admin session is unavailable');
  const { sessionToken } = await session.json();
  await page.addInitScript((token: string) => {
    localStorage.setItem('bos_session_token_v1', token);
    localStorage.setItem('bos_entry_choice_v1', 'signed-in');
  }, String(sessionToken));
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(String(error.message || error)));
  await page.goto('/#admin', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Enterprise Super Admin Console')).toBeVisible({ timeout: 30_000 });
  const missing: string[] = [];
  for (const label of SECTIONS) {
    const button = page.getByRole('button', { name: new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i') }).first();
    if (await button.count() === 0) { missing.push(label); continue; }
    await button.click();
    await expect(page.getByText('Enterprise Super Admin Console')).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(150);
  }
  expect(missing, `missing Admin nav sections: ${missing.join(', ')}`).toEqual([]);
  expect(pageErrors, `uncaught page errors: ${pageErrors.join(' | ')}`).toEqual([]);
});
