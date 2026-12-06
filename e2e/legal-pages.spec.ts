import { expect, test } from '@playwright/test';

test('public privacy, terms, and account-deletion pages are served without sign-in', async ({ request, page }) => {
  for (const path of ['/privacy', '/terms', '/refund-policy', '/account-deletion']) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    const body = await response.text();
    expect(body, path).toContain('<h1>');
    expect(body.toLowerCase(), path).toContain('bookourspace');
  }
  const deletion = await request.get('/account-deletion');
  const html = await deletion.text();
  expect(html).toContain('Delete your BookOurSpace account');
  expect(html).toContain('support@bookourspace.in');
  expect(html).toContain('CLOSE');

  await page.goto('/privacy');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Privacy Notice');
  await expect(page.getByRole('link', { name: 'Delete account' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Refunds' })).toBeVisible();

  await page.goto('/refund-policy');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Refund');
  await expect(page.getByText(/FREE_CANCELLATION_48H/)).toBeVisible();
});
