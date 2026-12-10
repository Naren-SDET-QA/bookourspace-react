import { expect, test, type Page } from '@playwright/test';

/**
 * Services voice search: permission, unsupported browsers, suggestions,
 * retry, and search integration. Product code never invents a transcript.
 * The "recognized speech fills search" case uses a page-level SpeechRecognition
 * double so the existing Services search can be asserted without a live mic.
 */

async function dismissWelcome(page: Page) {
  const welcome = page.getByTestId('bookourspace-welcome');
  if (await welcome.count()) {
    const guest = welcome.getByRole('button', { name: 'Explore Spaces as Guest', exact: true });
    if (await guest.isVisible().catch(() => false)) await guest.click();
  }
}

async function bootServices(page: Page) {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('bos_entry_choice_v1', 'guest');
      localStorage.setItem(
        'bos_privacy_consent_v1',
        JSON.stringify({ choice: 'essential', at: '2026-01-01T00:00:00.000Z' }),
      );
    } catch {
      /* ignore */
    }
  });
  await page.goto('/#services', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#root > *', { state: 'attached', timeout: 30_000 });
  await dismissWelcome(page);
  await expect(page.getByRole('button', { name: 'Open All Sections & Quick Menu' }))
    .toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('services-search-icon').or(page.locator('#triangle-service-search'))).toBeVisible({ timeout: 30_000 });
}

async function openVoice(page: Page) {
  const trigger = page.getByRole('banner').getByRole('button', { name: 'Search by voice', exact: true });
  await expect(trigger).toBeVisible();
  await trigger.click();
  const dialog = page.getByTestId('voice-search-dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

function installSpeechDouble(page: Page) {
  return page.evaluate(() => {
    class MockSpeechRecognition {
      continuous = false;
      interimResults = true;
      lang = 'en-IN';
      maxAlternatives = 1;
      onstart: ((ev?: Event) => void) | null = null;
      onend: ((ev?: Event) => void) | null = null;
      onerror: ((ev: { error?: string }) => void) | null = null;
      onresult: ((ev: unknown) => void) | null = null;
      onspeechend: ((ev?: Event) => void) | null = null;
      onaudiostart: ((ev?: Event) => void) | null = null;
      start() {
        const w = window as Window & { __BOS_VOICE_TEST_MODE?: string; __BOS_VOICE_TEST_TRANSCRIPT?: string; __BOS_VOICE_LAST_LANG?: string };
        w.__BOS_VOICE_LAST_LANG = this.lang;
        const mode = String(w.__BOS_VOICE_TEST_MODE || 'result');
        const transcript = String(w.__BOS_VOICE_TEST_TRANSCRIPT || '');
        queueMicrotask(() => {
          this.onstart?.(new Event('start'));
          if (mode === 'denied') {
            this.onerror?.({ error: 'not-allowed' });
            this.onend?.(new Event('end'));
            return;
          }
          if (mode === 'no-speech') {
            this.onerror?.({ error: 'no-speech' });
            this.onend?.(new Event('end'));
            return;
          }
          if (mode === 'listen') return;
          if (mode === 'interim') {
            this.onresult?.({
              resultIndex: 0,
              results: [{ 0: { transcript, confidence: 0.6 }, isFinal: false, length: 1 }],
            });
            this.onend?.(new Event('end'));
            return;
          }
          this.onresult?.({
            resultIndex: 0,
            results: [{ 0: { transcript, confidence: 0.99 }, isFinal: true, length: 1 }],
          });
          this.onend?.(new Event('end'));
        });
      }
      stop() {
        queueMicrotask(() => this.onend?.(new Event('end')));
      }
      abort() {
        queueMicrotask(() => {
          this.onerror?.({ error: 'aborted' });
          this.onend?.(new Event('end'));
        });
      }
    }
    (window as Window & { SpeechRecognition?: unknown }).SpeechRecognition = MockSpeechRecognition;
    (window as Window & { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition = MockSpeechRecognition;
  });
}

test.describe('services voice search', () => {
  test('opens Ready and does not auto-start the microphone', async ({ page }) => {
    await bootServices(page);
    const dialog = await openVoice(page);
    await expect(dialog).toHaveAttribute('data-voice-phase', /ready|unsupported|insecure/);
    await expect(dialog.getByRole('button', { name: 'Voice search', exact: true })).toHaveAttribute('aria-pressed', 'false');
    await expect(dialog.getByTestId('voice-search-phase')).toHaveText(/Ready|Unsupported/);
  });

  test('popular service suggestions search without microphone permission', async ({ page }) => {
    await bootServices(page);
    const dialog = await openVoice(page);
    await dialog.getByRole('button', { name: 'House cleaning', exact: true }).click();
    await expect(page.getByTestId('voice-search-dialog')).toHaveCount(0);
    const search = page.locator('#triangle-service-search, #service-search').first();
    await expect(search).toHaveValue('House cleaning');
  });

  test('unsupported browser shows Unsupported and keeps suggestions', async ({ page }) => {
    await page.addInitScript(() => {
      delete (window as Window & { SpeechRecognition?: unknown }).SpeechRecognition;
      delete (window as Window & { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
    });
    await bootServices(page);
    const dialog = await openVoice(page);
    await expect(dialog).toHaveAttribute('data-voice-phase', 'unsupported');
    await expect(dialog.getByTestId('voice-search-phase')).toHaveText('Unsupported');
    await expect(dialog.getByRole('button', { name: 'Voice search', exact: true })).toBeDisabled();
    await dialog.getByRole('button', { name: 'Electrician', exact: true }).click();
    const search = page.locator('#triangle-service-search, #service-search').first();
    await expect(search).toHaveValue('Electrician');
  });

  test('permission denied is a distinct state with retry', async ({ page }) => {
    await bootServices(page);
    await installSpeechDouble(page);
    await page.evaluate(() => {
      (window as Window & { __BOS_VOICE_TEST_MODE?: string }).__BOS_VOICE_TEST_MODE = 'denied';
    });
    const dialog = await openVoice(page);
    await dialog.getByRole('button', { name: 'Voice search', exact: true }).click();
    await expect(dialog).toHaveAttribute('data-voice-phase', 'permission-denied');
    await expect(dialog.getByTestId('voice-search-phase')).toHaveText('Permission denied');
    await expect(dialog.getByRole('button', { name: 'Try again', exact: true })).toBeVisible();
  });

  test('no-speech can be retried from Try again', async ({ page }) => {
    await bootServices(page);
    await installSpeechDouble(page);
    await page.evaluate(() => {
      (window as Window & { __BOS_VOICE_TEST_MODE?: string }).__BOS_VOICE_TEST_MODE = 'no-speech';
    });
    const dialog = await openVoice(page);
    await dialog.getByRole('button', { name: 'Voice search', exact: true }).click();
    await expect(dialog).toHaveAttribute('data-voice-phase', 'no-speech');
    await page.evaluate(() => {
      (window as Window & { __BOS_VOICE_TEST_MODE?: string }).__BOS_VOICE_TEST_MODE = 'listen';
    });
    await dialog.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(dialog).toHaveAttribute('data-voice-phase', 'listening');
    await expect(dialog.getByRole('button', { name: 'Voice search', exact: true })).toHaveAttribute('aria-pressed', 'true');
  });

  test('a recognized final transcript populates Services search', async ({ page }) => {
    await bootServices(page);
    await installSpeechDouble(page);
    await page.evaluate(() => {
      const w = window as Window & { __BOS_VOICE_TEST_MODE?: string; __BOS_VOICE_TEST_TRANSCRIPT?: string };
      w.__BOS_VOICE_TEST_MODE = 'result';
      w.__BOS_VOICE_TEST_TRANSCRIPT = 'Plumbing';
    });
    const dialog = await openVoice(page);
    await dialog.getByRole('button', { name: 'Voice search', exact: true }).click();
    await expect(page.getByTestId('voice-search-dialog')).toHaveCount(0, { timeout: 10_000 });
    const search = page.locator('#triangle-service-search, #service-search').first();
    await expect(search).toHaveValue('Plumbing');
    await expect(page.getByRole('button', { name: 'Plumbing', exact: true })).toBeVisible();
  });

  test('language picker sets SpeechRecognition.lang and keeps the spoken words', async ({ page }) => {
    await bootServices(page);
    await installSpeechDouble(page);
    await page.evaluate(() => {
      const w = window as Window & { __BOS_VOICE_TEST_MODE?: string; __BOS_VOICE_TEST_TRANSCRIPT?: string };
      w.__BOS_VOICE_TEST_MODE = 'listen';
      w.__BOS_VOICE_TEST_TRANSCRIPT = '';
    });
    const dialog = await openVoice(page);
    const lang = dialog.getByLabel('Voice search language');
    await expect(lang).toBeVisible();
    await lang.selectOption('te');
    await expect(dialog).toHaveAttribute('data-voice-lang', 'te-IN');
    await lang.selectOption('hi');
    await expect(dialog).toHaveAttribute('data-voice-lang', 'hi-IN');
    await lang.selectOption('en');
    await dialog.getByRole('button', { name: 'Voice search', exact: true }).click();
    await expect.poll(async () => page.evaluate(() => (window as Window & { __BOS_VOICE_LAST_LANG?: string }).__BOS_VOICE_LAST_LANG || '')).toBe('en-IN');
  });

  test('interim speech still fills Services search when the engine never marks a final', async ({ page }) => {
    await bootServices(page);
    await installSpeechDouble(page);
    await page.evaluate(() => {
      const w = window as Window & { __BOS_VOICE_TEST_MODE?: string; __BOS_VOICE_TEST_TRANSCRIPT?: string };
      w.__BOS_VOICE_TEST_MODE = 'interim';
      w.__BOS_VOICE_TEST_TRANSCRIPT = 'Electrician';
    });
    const dialog = await openVoice(page);
    await dialog.getByRole('button', { name: 'Voice search', exact: true }).click();
    await expect(page.getByTestId('voice-search-dialog')).toHaveCount(0, { timeout: 10_000 });
    const search = page.locator('#triangle-service-search, #service-search').first();
    await expect(search).toHaveValue('Electrician');
  });

  test('closing while listening does not throw', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await bootServices(page);
    await installSpeechDouble(page);
    await page.evaluate(() => {
      (window as Window & { __BOS_VOICE_TEST_MODE?: string }).__BOS_VOICE_TEST_MODE = 'listen';
    });
    const dialog = await openVoice(page);
    await dialog.getByRole('button', { name: 'Voice search', exact: true }).click();
    await expect(dialog).toHaveAttribute('data-voice-phase', 'listening');
    await dialog.getByRole('button', { name: 'Close voice search', exact: true }).click();
    await expect(page.getByTestId('voice-search-dialog')).toHaveCount(0);
    expect(pageErrors, pageErrors.join(' | ')).toEqual([]);
  });

  test('mobile viewport keeps suggestions and Ready state', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await bootServices(page);
    const dialog = await openVoice(page);
    await expect(dialog.getByRole('button', { name: 'House cleaning', exact: true })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Voice search', exact: true })).toHaveAttribute('aria-pressed', 'false');
    await expect(dialog.getByLabel('Voice search language')).toBeVisible();
    await expect(page.getByRole('banner').getByRole('button', { name: 'Search by voice', exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'AC repair', exact: true }).click();
    const search = page.locator('#triangle-service-search, #service-search').first();
    await expect(search).toHaveValue('AC repair');
  });
});

test.describe('native SpeechRecognition where the engine exposes it', () => {
  test('tapping the mic uses the real API and does not invent a transcript', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Web Speech is exercised on Chromium; other engines are covered as unsupported or vendor-specific');
    await page.context().grantPermissions(['microphone']);
    await bootServices(page);
    const hasCtor = await page.evaluate(() => Boolean((window as Window & { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).SpeechRecognition || (window as Window & { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition));
    const dialog = await openVoice(page);
    if (!hasCtor) {
      await expect(dialog).toHaveAttribute('data-voice-phase', /unsupported|insecure/);
      return;
    }
    await dialog.getByRole('button', { name: 'Voice search', exact: true }).click();
    await expect.poll(async () => dialog.getAttribute('data-voice-phase'), { timeout: 8_000 }).not.toBe('ready');
    const phase = await dialog.getAttribute('data-voice-phase');
    expect(['listening', 'processing', 'result', 'no-speech', 'permission-denied', 'error', 'unsupported', 'insecure']).toContain(phase);
    const transcriptCount = await dialog.getByTestId('voice-search-transcript').count();
    if (phase !== 'result' && phase !== 'processing' && phase !== 'listening') {
      expect(transcriptCount).toBe(0);
    }
  });
});
