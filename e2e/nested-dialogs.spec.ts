import { expect, test } from '@playwright/test';

/**
 * The provider listing wizard mounts the Universal Object Editor while the
 * wizard itself is still open, so two overlays share `document` key listeners.
 * This is the only nested-dialog flow in the app; it must prove that one
 * Escape closes only the editor and that focus is restored down the stack.
 *
 * It needs the local demo provider account, which is rendered only while demo
 * data is enabled (the default for `npm run dev:local` and the Playwright
 * harness). The AI Studio preview and `BOS_E2E_NO_DEMO` runs drop that account.
 */
test.describe('nested dialogs', () => {
  test.skip(
    process.env.BOS_E2E_NO_DEMO === '1' || process.env.BOS_E2E_AI_STUDIO === '1',
    'requires the local demo host account',
  );

  test('Escape closes only the topmost dialog and restores focus down the stack', async ({ page }) => {
    await page.goto('/');
    // The shared harness storage state starts as a guest; the demo entry screen
    // (and its seeded provider account) only appears without a stored choice.
    await page.evaluate(() => localStorage.removeItem('bos_entry_choice_v1'));
    await page.reload();

    const demoHost = page.getByRole('button', { name: 'Demo host' });
    await expect(demoHost).toBeVisible({ timeout: 30_000 });
    await demoHost.click();
    // The demo sign-in stores the seeded provider session and reloads the app.
    await page.waitForLoadState('load');

    const postFree = page.locator('footer').getByRole('button', { name: /Post Free/i });
    await expect(postFree).toBeVisible({ timeout: 30_000 });
    await postFree.click();

    const wizard = page.locator('[aria-labelledby="post-listing-title"]');
    await expect(wizard).toBeVisible({ timeout: 15_000 });

    const plugAndPlay = wizard.getByRole('button', { name: /Plug & Play Web Elements/i });
    await expect(plugAndPlay).toBeVisible({ timeout: 15_000 });
    await plugAndPlay.click();

    const editor = page.locator('[aria-labelledby="universal-object-editor-title"]');
    await expect(editor).toBeVisible({ timeout: 15_000 });
    // Parent and child are genuinely mounted at the same time.
    await expect(page.getByRole('dialog')).toHaveCount(2);

    await page.keyboard.press('Escape');
    await expect(editor).toHaveCount(0);
    await expect(wizard).toBeVisible();
    // Focus returns to the control inside the still-open parent that opened it.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const panel = document.querySelector('[aria-labelledby="post-listing-title"]');
          return Boolean(panel && document.activeElement && panel.contains(document.activeElement));
        }),
      )
      .toBe(true);

    await page.keyboard.press('Escape');
    await expect(wizard).toHaveCount(0);
    await expect(postFree).toBeFocused();
  });
});
