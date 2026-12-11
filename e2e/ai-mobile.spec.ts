import { expect, test } from '@playwright/test';

test.describe('AI discovery mobile surface', () => {
  test('AI panel is responsive, localized and fails safely when live RAG is off', async ({ page, request }) => {
    const session = await request.post('/api/auth/local-dev/session', { data: { role: 'customer' } });
    test.skip(session.status() !== 200, 'local-dev customer session is unavailable');
    const token = (await session.json()).sessionToken as string;
    await page.addInitScript((value: string) => {
      localStorage.setItem('bos_session_token_v1', value);
      localStorage.setItem('bos_entry_choice_v1', 'signed-in');
      localStorage.setItem('bos_privacy_consent_v1', JSON.stringify({ choice: 'essential', at: '2026-01-01T00:00:00.000Z' }));
    }, token);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('region', { name: 'AI discovery' })).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: /Search with AI/ }).click();
    const input = page.getByLabel('Ask BookOurSpace AI');
    await expect(input).toBeVisible();
    await input.fill('Wedding hall in Hyderabad for 500 guests');
    await input.press('Enter');
    await expect(page.getByRole('alert')).toContainText(/LIVE_RAG_DISABLED|AI search is unavailable/, { timeout: 20_000 });

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);

    await page.getByRole('combobox', { name: 'Select Language' }).first().selectOption('te');
    await expect(page.getByText('AI తో వెతకండి')).toBeVisible({ timeout: 15_000 });
  });
});
