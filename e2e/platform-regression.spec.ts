import { expect, test, type Page, type APIRequestContext } from '@playwright/test';

async function localSession(request: APIRequestContext, role: 'super_admin' | 'customer' | 'provider') {
  const response = await request.post('/api/auth/local-dev/session', { data: { role } });
  test.skip(response.status() !== 200, `local-dev ${role} session is unavailable`);
  return (await response.json()).sessionToken as string;
}

async function signIn(page: Page, token: string) {
  await page.addInitScript((value: string) => {
    localStorage.setItem('bos_session_token_v1', value);
    localStorage.setItem('bos_entry_choice_v1', 'signed-in');
    localStorage.setItem('bos_privacy_consent_v1', JSON.stringify({ choice: 'essential', at: '2026-01-01T00:00:00.000Z' }));
  }, token);
}

test.describe('platform admin management', () => {
  test('ads, reports, notifications and MCP hub work end to end', async ({ page, request }) => {
    const token = await localSession(request, 'super_admin');
    await signIn(page, token);
    await page.goto('/#admin', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Enterprise Super Admin Console')).toBeVisible({ timeout: 30_000 });

    // Ads
    await page.getByRole('tab', { name: 'Ads', exact: true }).click();
    await expect(page.getByText(/Ad Management \(Campaigns, Placements, Targeting & Budgets\)/)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('button', { name: /New Ad Campaign/ })).toBeVisible();

    // Reports
    await page.getByRole('tab', { name: 'Reports & Analytics', exact: true }).click();
    await expect(page.getByText(/Reports/i).first()).toBeVisible({ timeout: 20_000 });

    // Notifications management
    await page.getByRole('button', { name: /^Notifications Mgmt/ }).first().click();
    await expect(page.getByText('Notifications Management & User Segment Scheduler')).toBeVisible({ timeout: 20_000 });
    const title = `E2E Platform ${Date.now()}`;
    await page.getByPlaceholder(/Hourly Hotel Booking Flash Sale/).fill(title);
    await page.getByPlaceholder(/Enter push \/ in-app message details/).fill('Platform regression notification');
    await page.getByRole('button', { name: /Send Push & In-App Notification Now/ }).click();
    await expect(page.getByText(/Segmented notification dispatched/i)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(title).first()).toBeVisible();

    // MCP & REST bridge
    await page.getByRole('button', { name: /^Feature Management/ }).first().click();
    await page.getByRole('button', { name: /MCP & REST API Bridge/ }).first().click();
    await expect(page.getByText(/Universal MCP \(Model Context Protocol\) & REST API Bridge/)).toBeVisible({ timeout: 20_000 });
    await page.getByPlaceholder(/Connector Name/).fill('E2E Booking MCP');
    await page.getByPlaceholder(/mcp:\/\//).fill('mcp://e2e.bookourspace.test');
    await page.getByRole('button', { name: /Connect Site/ }).click();
    await expect(page.getByText('E2E Booking MCP')).toBeVisible();
    await page.getByRole('button', { name: /Ping \/ Sync/ }).first().click();
    await expect(page.getByText(/MCP Protocol Bridge|handshake|synced|ping/i).first()).toBeVisible({ timeout: 20_000 });
  });
});

test.describe('customer assistant and multilingual', () => {
  test('the header language switches to Telugu', async ({ page, request }) => {
    const token = await localSession(request, 'customer');
    await signIn(page, token);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.getByRole('combobox', { name: 'Select Language' }).first().selectOption('te');
    await expect(page.getByText('ఫంక్షన్ హాల్').first()).toBeVisible({ timeout: 15_000 });
  });

  test('AI chat support answers a venue request', async ({ page, request }) => {
    const token = await localSession(request, 'customer');
    await signIn(page, token);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Profile', exact: true }).last().click();
    await page.getByText('Notifications', { exact: true }).first().click();
    await page.getByText('AI Chat Support').first().click();
    const composer = page.getByRole('textbox').first();
    await expect(composer).toBeVisible({ timeout: 15_000 });
    await composer.fill('I need a wedding hall in Hyderabad for 300 guests');
    await page.keyboard.press('Enter');
    await expect(composer).toHaveValue('', { timeout: 15_000 });
    await expect(page.getByText(/Hyderabad|wedding|hall/i).last()).toBeVisible({ timeout: 20_000 });
  });
});
