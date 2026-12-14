import { expect, test } from '@playwright/test';

/**
 * Production-URL smoke. Skips unless the owner sets:
 *   BOS_PRODUCTION_E2E_APPROVED=<https origin>
 *   E2E_PRODUCTION_BASE_URL=<same origin>
 * Refuses development Supabase hosts. Performs GET-only checks.
 */

const approved = String(process.env.BOS_PRODUCTION_E2E_APPROVED || '').replace(/\/$/, '');
const origin = String(process.env.E2E_PRODUCTION_BASE_URL || '').replace(/\/$/, '');
// Canonical production identity is obkfgxjzlscungkhbyvq (see
// docs/ai/BOOKOURSPACE_ENVIRONMENT_TRUTH_REPORT.md and Phase 68 hosted
// verification). It must not be treated as a development host, otherwise the
// owner-approved production smoke can never run. Other historical project refs
// remain refused.
const developmentHosts = [
  'ezrxykyocgbolpaebnqx.supabase.co',
  'sfoizxarbljhldmkgsma.supabase.co',
];

const authorized = Boolean(approved && origin && approved === origin && origin.startsWith('https://'));

test.describe('production hosted GET smoke', () => {
  test.skip(!authorized, 'Set BOS_PRODUCTION_E2E_APPROVED and E2E_PRODUCTION_BASE_URL to the same https origin after owner yes.');

  test('refuses development hosts and checks live/legal/ads fail-closed', async ({ request }) => {
    expect(origin.startsWith('https://')).toBeTruthy();
    for (const host of developmentHosts) {
      expect(origin.includes(host), host).toBeFalsy();
    }
    const live = await request.get(`${origin}/health/live`);
    expect(live.status()).toBe(200);

    for (const path of ['/privacy', '/terms', '/refund-policy', '/account-deletion']) {
      const page = await request.get(`${origin}${path}`);
      expect(page.status(), path).toBe(200);
      expect((await page.text()).toLowerCase()).toContain('bookourspace');
    }

    const ads = await request.get(`${origin}/api/ads`);
    expect([200, 503]).toContain(ads.status());
    const mail = await request.get(`${origin}/api/mail/status`);
    expect(mail.status()).toBe(200);
    const mailBody = await mail.json();
    expect(mailBody.ok).toBeTruthy();
    expect(['none', 'smtp', 'resend']).toContain(mailBody.provider);
  });
});
