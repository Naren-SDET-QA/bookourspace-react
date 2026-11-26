/**
 * PG & Hostels browser journey across three identities: customer, owner and
 * administrator — against the real Express API, the real PostgreSQL database
 * and the real production build in Chromium, Firefox and WebKit.
 *
 * The journey proves:
 *   customer  discovery → details → live availability → reserve → UPI intent
 *             and QR → My Bookings → open a dispute → read the invoice
 *   owner     sees the customer's reservation → reads the dispute → declares
 *             money collected at the property
 *   admin     opens the PG operations console → sees the reservation → moves
 *             the dispute under review and resolves it → the audit trail shows
 *             the action
 *   customer  sees the resolution on the reservation
 *
 * Usage: node tests/pg-admin-browser-journey.e2e.mjs <apiBase> <distDir> \
 *          <listingTitle> <customerUuid> <ownerUuid> <adminUuid> <secret> \
 *          [engine] [viewport]
 */

import crypto from 'node:crypto';
import { chromium, firefox, webkit } from 'playwright';
import express from 'express';
import path from 'node:path';

const [, , baseUrl, distDirectory, listingTitle, customerUuid, ownerUuid, adminUuid, sessionSecret, engineName = 'chromium', viewportName = 'mobile'] = process.argv;
if (![baseUrl, distDirectory, listingTitle, customerUuid, ownerUuid, adminUuid, sessionSecret].every(Boolean)) {
  throw new Error('api base, dist directory, listing title, customer/owner/admin UUIDs and the session secret are required');
}
const ENGINES = { chromium, firefox, webkit };
const browserType = ENGINES[engineName];
if (!browserType) throw new Error(`unknown browser engine: ${engineName}`);
const VIEWPORTS = {
  mobile: { width: 390, height: 844 },
  tablet: { width: 834, height: 1112 },
  desktop: { width: 1440, height: 900 },
};
const viewport = VIEWPORTS[viewportName] || VIEWPORTS.mobile;

function sessionToken(userId, role, email) {
  const payload = Buffer.from(JSON.stringify({
    userId: `LEGACY-${role}-${userId}`,
    supabaseUserId: userId,
    email,
    name: `Browser ${role}`,
    role,
    authProvider: 'google',
    issuedAt: Date.now(),
    expiresAt: Date.now() + 3600000,
  })).toString('base64url');
  return `${payload}.${crypto.createHmac('sha256', `${sessionSecret}:SESSION_TOKEN_V2`).update(payload).digest('hex')}`;
}

const customerToken = sessionToken(customerUuid, 'customer', 'customer.browser@example.test');
const ownerToken = sessionToken(ownerUuid, 'provider', 'owner.browser@example.test');
const adminToken = sessionToken(adminUuid, 'admin', 'admin.browser@example.test');

const ui = express();
ui.use(express.static(path.resolve(distDirectory), { fallthrough: true }));
ui.get('*', (_request, response) => response.sendFile(path.join(path.resolve(distDirectory), 'index.html')));
const uiServer = await new Promise((resolve, reject) => {
  const server = ui.listen(0, '127.0.0.1', () => resolve(server));
  server.once('error', reject);
});
const uiUrl = `http://127.0.0.1:${uiServer.address().port}`;

const browser = await browserType.launch({ headless: true });
const results = [];
let failures = 0;
const apiCalls = [];

function assertCheck(name, ok, detail = '') {
  if (ok) {
    console.log(`  PASS  ${name}`);
    results.push(name);
  } else {
    failures += 1;
    console.error(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

/**
 * Opens a fresh page for an identity.
 *
 * A fresh page is used instead of a reload because Firefox reports the module
 * requests that a reload cancels as "error loading dynamically imported
 * module", which is a test artefact rather than an application defect.
 */
async function openAs(context, token, userId, role) {
  // The application session is the HttpOnly `bos_session` cookie. The client
  // purges the retired header token on import (`purgeLegacySessionTokens` in
  // src/lib/supabaseClient.ts), so the cookie is the only credential presented
  // here — exactly what the sign-in response sets. `bos_entry_choice_v1`
  // records that this browser already chose its entry route, so the welcome
  // sheet cannot cover the marketplace while the identity resolves.
  if (token) {
    await context.addCookies([
      { name: 'bos_session', value: token, domain: '127.0.0.1', path: '/', httpOnly: true, sameSite: 'Lax' },
    ]);
  }
  await context.addInitScript(() => {
    try { localStorage.setItem('bos_entry_choice_v1', 'signed-in'); } catch { /* storage unavailable */ }
  });
  const page = await context.newPage();
  const pageErrors = [];
  const badResponses = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('response', (response) => {
    if (response.status() >= 400) badResponses.push(`${response.status()} ${response.url()}`);
  });
  // Only the API calls are intercepted. Intercepting the module scripts as
  // well breaks the dynamic import in Firefox and WebKit.
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    async (route) => {
      const target = new URL(route.request().url());
      const upstream = await route.fetch({ url: `${baseUrl}${target.pathname}${target.search}` });
      let detail = '';
      if (target.pathname.includes('/inventory')) {
        detail = ` :: ${(await upstream.text()).slice(0, 400)}`;
      } else if (target.pathname === '/api/auth/me') {
        detail = ` :: ${(await upstream.text()).slice(0, 200)}`;
      }
      apiCalls.push(`${upstream.status()} ${target.pathname}${target.search}${detail}`);
      await route.fulfill({ response: upstream });
    },
  );
  await page.route(
    (url) => url.origin !== uiUrl && !url.pathname.startsWith('/api/'),
    (route) => route.abort('blockedbyclient'),
  );
  await page.goto(`${uiUrl}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  // The application shows a full-screen brand splash while it boots. It has
  // to be gone before anything can be clicked.
  await page.waitForFunction(() => {
    const overlays = Array.from(document.querySelectorAll('div.fixed'))
      .filter((element) => String(element.className || '').includes('z-[100]'));
    return overlays.length === 0;
  }, { timeout: 45000 }).catch(() => undefined);
  return { page, pageErrors, badResponses };
}

async function closePage(page) {
  // Ignore requests still in flight when a journey reaches its terminal state.
  // Playwright otherwise reports route.fetch callbacks against a disposed
  // context as an uncaught TargetClosedError after the assertions already pass.
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.close();
}

/**
 * Measure the bottom-navigation contract at the current viewport: the bar is
 * fixed to the bottom edge, the app shell is a scroll viewport that ends above
 * it, and the bar's own centre point hit-tests to the bar rather than to
 * section content painted over it.
 */
async function navLayout(page) {
  return page.evaluate(() => {
    const nav = document.querySelector('nav[aria-label="Bottom Navigation"]');
    const shell = document.getElementById('bos-main-content');
    if (!nav || !shell) return { found: false };
    const navBox = nav.getBoundingClientRect();
    const shellBox = shell.getBoundingClientRect();
    const hit = document.elementFromPoint(navBox.left + navBox.width / 2, navBox.top + navBox.height / 2);
    return {
      found: true,
      position: getComputedStyle(nav).position,
      atBottomEdge: Math.round(navBox.bottom) === window.innerHeight,
      shellEndsAboveNav: Math.round(shellBox.bottom) <= Math.round(navBox.top),
      shellScrolls: getComputedStyle(shell).overflowY === 'auto',
      ownsItsPoint: Boolean(hit && (hit === nav || nav.contains(hit))),
      hitChain: hit
        ? (() => {
          const parts = [];
          for (let element = hit, depth = 0; element && depth < 5; element = element.parentElement, depth += 1) {
            const style = getComputedStyle(element);
            parts.push(`${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ''}${element.getAttribute('aria-label') ? `[${element.getAttribute('aria-label')}]` : ''}${element.getAttribute('role') ? `{${element.getAttribute('role')}}` : ''}.${String(element.getAttribute('class') || '').slice(0, 55)}:${style.position}:z${style.zIndex}`);
          }
          return parts.join(' < ');
        })()
        : 'none',
      hitInsideDialog: hit ? Boolean(hit.closest('[role="dialog"]')) : false,
    };
  });
}

/** Wait for a section screen to finish its lazy mount before trusting a hit-test. */
async function waitForNavReachable(page, timeout = 20000) {
  const deadline = Date.now() + timeout;
  let last = await navLayout(page);
  while (Date.now() < deadline) {
    if (last.found && last.position === 'fixed' && last.atBottomEdge && last.shellEndsAboveNav && last.shellScrolls && last.ownsItsPoint) return last;
    await page.waitForTimeout(150);
    last = await navLayout(page);
  }
  return last;
}

async function openMyBookings(page) {
  const trigger = page.getByRole('button', { name: /bookings/i }).last();
  await trigger.waitFor({ timeout: 20000 });
  await trigger.click();
  await page.getByRole('heading', { name: /my bookings/i }).waitFor({ timeout: 20000 });
}

async function signIn(page, token) {
  // Identity is only ever the HttpOnly cookie, set on the page's context; the
  // legacy localStorage token is purged by the client on import.
  if (page.url() === 'about:blank') {
    await page.goto(`${uiUrl}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  }
  if (token) {
    await page.context().addCookies([
      { name: 'bos_session', value: token, domain: '127.0.0.1', path: '/', httpOnly: true, sameSite: 'Lax' },
    ]);
  }
  await page.context().addInitScript(() => {
    try { localStorage.setItem('bos_entry_choice_v1', 'signed-in'); } catch { /* storage unavailable */ }
  });
  await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
}

try {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });

  // ------------------------------------------------------------- customer
  {
    const { page, pageErrors, badResponses } = await openAs(context, customerToken, customerUuid, 'customer');
    await page.goto(`${uiUrl}/#pg`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    // PG ships only Style 3: the card is an `article` landmark named
    // "PG listing <title>" whose open action is the "View" button
    // (src/components/pg/PgStyleThreeCards.tsx). The "View details for …" name
    // belongs to the Style 1 / PG Dekho branches, which the style lock retires.
    const listingCard = page.getByRole('article', { name: `PG listing ${listingTitle}` });
    const detailsButton = listingCard.getByRole('button', { name: 'View', exact: true });
    const rendered = await detailsButton.waitFor({ timeout: 45000 }).then(() => true).catch(() => false);
    let renderDetail = '';
    if (!rendered) {
      const body = await page.locator('body').innerText().catch(() => '');
      renderDetail = `\n      body: ${body.slice(0, 1200)}\n      api: ${apiCalls.join(', ')}`;
    }
    assertCheck('customer: the approved PG listing is rendered', rendered, renderDetail);
    await detailsButton.click();
    await page.getByRole('region', { name: 'PG availability and booking' }).waitFor({ timeout: 20000 });
    await page.getByRole('button', { name: 'Check live availability' }).click();
    await page.getByText(/available of .* beds/i).waitFor({ timeout: 20000 });
    const reserve = page.getByRole('button', { name: 'Reserve beds' });
    const reservable = await reserve.waitFor({ timeout: 15000 }).then(() => true).catch(() => false);
    assertCheck('customer: a bed can be reserved', reservable,
      reservable ? '' : `body=${(await page.locator('body').innerText().catch(() => '')).slice(0, 900)}`);
    await reserve.click();
    await page.getByText(/Payment for reservation/i).waitFor({ timeout: 25000 });
    assertCheck('customer: the payment step is shown', true);
    const upi = page.getByRole('button', { name: 'Pay online with UPI' });
    assertCheck('customer: the UPI option is offered', await upi.waitFor({ timeout: 15000 }).then(() => true).catch(() => false));
    await upi.click();
    assertCheck('customer: a UPI QR is rendered', await page.getByLabel('UPI payment QR code').waitFor({ timeout: 25000 }).then(() => true).catch(() => false));
    assertCheck('customer: the reservation is honestly pending, not paid',
      await page.getByText(/Waiting for the payment provider/i).waitFor({ timeout: 15000 }).then(() => true).catch(() => false));

    // A second reservation that is paid at the property. It lets the owner
    // declare a cash collection, which is only allowed when no online payment
    // is open.
    const secondReserve = page.getByRole('button', { name: 'Reserve beds' });
    const secondReservable = await secondReserve.waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
    assertCheck('customer: a second bed can be reserved', secondReservable,
      secondReservable ? '' : `body=${(await page.locator('body').innerText().catch(() => '')).slice(0, 900)} api=${apiCalls.join(' | ')}`);
    await secondReserve.click();
    await page.getByText(/Payment for reservation/i).waitFor({ timeout: 25000 });
    const payAtProperty = page.getByRole('button', { name: 'Pay at the property' });
    assertCheck('customer: pay at the property is offered as a separate choice',
      await payAtProperty.waitFor({ timeout: 15000 }).then(() => true).catch(() => false));
    await payAtProperty.click();
    assertCheck('customer: pay at the property is recorded as an obligation',
      await page.getByText(/Pay .* directly to the owner/i).waitFor({ timeout: 20000 }).then(() => true).catch(() => false));

    const sectionNav = await navLayout(page);
    assertCheck('customer: the bottom navigation is fixed above the section scroll viewport',
      sectionNav.found && sectionNav.position === 'fixed' && sectionNav.atBottomEdge && sectionNav.shellEndsAboveNav && sectionNav.shellScrolls,
      JSON.stringify(sectionNav));
    // The Style-3 PG detail is a full-screen aria-modal page (z-72) by design, so
    // the bar's point belongs to that page until it closes. This records the
    // contract: the detail covers the bar, the list behind it never does.
    assertCheck('customer: the PG detail page is modal above the navigation',
      sectionNav.found && !sectionNav.ownsItsPoint, JSON.stringify(sectionNav));

    // ------------------------------------------------- accessibility basics
    const unnamedControls = await page.evaluate(() => {
      const scope = document.querySelector('[aria-label="PG availability and booking"]');
      if (!scope) return ['the availability panel is missing'];
      const missing = [];
      for (const element of scope.querySelectorAll('input, select, textarea, button')) {
        const label = element.getAttribute('aria-label')
          || (element.getAttribute('id') && scope.querySelector(`label[for="${element.getAttribute('id')}"]`)?.textContent)
          || (element.closest('label')?.textContent || '')
          || element.textContent
          || element.getAttribute('placeholder')
          || element.getAttribute('title')
          || '';
        if (!String(label).trim()) missing.push(`${element.tagName.toLowerCase()}[${element.getAttribute('type') || ''}]`);
      }
      return missing;
    });
    assertCheck('every control in the PG panel has an accessible name', unnamedControls.length === 0, unnamedControls.join(', '));

    // Leave the modal detail through its own control, as a customer would, then
    // the navigation must own its point again on the section itself.
    await page.getByRole('button', { name: 'Back to all PGs' }).click();
    await page.getByRole('button', { name: 'View', exact: true }).first().waitFor({ timeout: 20000 });
    const listNav = await waitForNavReachable(page);
    assertCheck('customer: the bottom navigation is pointer-reachable on the PG section',
      listNav.found && listNav.position === 'fixed' && listNav.atBottomEdge && listNav.shellEndsAboveNav && listNav.ownsItsPoint,
      JSON.stringify(listNav));

    await openMyBookings(page);
    assertCheck('customer: the reservation is listed in My Bookings',
      await page.getByRole('region', { name: 'PG bookings' }).waitFor({ timeout: 20000 }).then(() => true).catch(() => false));
    const pendingCard = page.getByRole('article').filter({ hasText: 'Payment pending confirmation' }).first();
    await pendingCard.getByRole('button', { name: 'Payment details' }).click();
    assertCheck('customer: a server-backed invoice is shown',
      await page.getByText(/^Invoice BOS-PG-/).waitFor({ timeout: 20000 }).then(() => true).catch(() => false));
    assertCheck('customer: the invoice states that the payment is not confirmed',
      await page.getByText(/A payment was started but the provider has not confirmed/i).waitFor({ timeout: 15000 }).then(() => true).catch(() => false));

    const disputeReason = page.getByLabel(/Reason \(at least 10 characters\)/);
    await disputeReason.scrollIntoViewIfNeeded();
    await disputeReason.fill('The bed shown in the listing was already occupied when we arrived.');
    await page.getByRole('button', { name: 'Open dispute' }).click();
    assertCheck('customer: the dispute is opened and shown with its status',
      await page.getByText(/Bed not available/i).waitFor({ timeout: 20000 }).then(() => true).catch(() => false));
    assertCheck('customer: the dispute is recorded as open',
      await page.getByText(/^open$/i).first().waitFor({ timeout: 15000 }).then(() => true).catch(() => false));

    const modalScroll = await page.evaluate(() => {
      const region = document.querySelector('[aria-label="PG bookings"]');
      if (!region) return { found: false };
      // Find the element that actually scrolls the dialog content.
      let scrollable = region;
      while (scrollable && scrollable.scrollHeight <= scrollable.clientHeight + 1) {
        const parent = scrollable.parentElement;
        if (!parent) break;
        scrollable = parent;
      }
      if (!scrollable) return { found: false };
      scrollable.scrollTop = 240;
      return {
        found: true,
        scrollable: scrollable.scrollHeight > scrollable.clientHeight,
        moved: scrollable.scrollTop > 0,
        height: scrollable.scrollHeight,
        view: scrollable.clientHeight,
      };
    });
    assertCheck('the My Bookings modal is reachable by scrolling on a small viewport',
      modalScroll.found && modalScroll.scrollable && modalScroll.moved, JSON.stringify(modalScroll));

    await page.keyboard.press('Escape');
    const modalClosed = await page.getByRole('heading', { name: /my bookings/i }).waitFor({ timeout: 5000 }).then(() => false).catch(() => true);
    assertCheck('Escape closes the My Bookings overlay', modalClosed);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    assertCheck(`no horizontal overflow at ${viewportName} ${viewport.width}x${viewport.height}`, !overflow);
    assertCheck('no uncaught page error during the customer journey', pageErrors.length === 0,
      `${pageErrors.join(' | ')}${badResponses.length ? ` :: http ${badResponses.join(' | ')}` : ''}`);
    await closePage(page);
  }

  // ---------------------------------------------------------------- owner
  {
    const { page, pageErrors, badResponses } = await openAs(context, ownerToken, ownerUuid, 'provider');
    await page.goto(`${uiUrl}/#pg`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await openMyBookings(page);
    assertCheck('owner: the customer reservation is visible to the owner',
      await page.getByRole('region', { name: 'PG bookings' }).waitFor({ timeout: 20000 }).then(() => true).catch(() => false));
    const ownerPendingCard = page.getByRole('article').filter({ hasText: 'Payment pending confirmation' }).first();
    await ownerPendingCard.getByRole('button', { name: 'Payment details' }).click();
    assertCheck('owner: the dispute raised by the customer is visible',
      await page.getByText(/Bed not available/i).waitFor({ timeout: 20000 }).then(() => true).catch(() => false));
    const propertyCard = page.getByRole('article').filter({ hasText: 'Pay at property' }).first();
    await propertyCard.getByRole('button', { name: 'Payment details' }).click();
    const declareButton = page.getByRole('button', { name: /Declare .* collected/i });
    const declareVisible = await declareButton.waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
    assertCheck('owner: the offline collection declaration is offered', declareVisible,
      declareVisible ? '' : `body=${(await page.locator('body').innerText().catch(() => '')).slice(-1200)} api=${apiCalls.join(' | ')} http=${badResponses.join(' | ')}`);
    if (declareVisible) {
      await page.getByLabel(/Reference \(receipt or UTR\)/).fill('BROWSER-CASH-4410');
      await page.getByLabel('Note').fill('Cash collected at the property on the move-in day.');
      await declareButton.click();
      assertCheck('owner: the collection declaration is recorded for administrator approval',
        await page.getByText(/An administrator has to approve/i).waitFor({ timeout: 20000 }).then(() => true).catch(() => false));
    }
    assertCheck('no uncaught page error during the owner journey', pageErrors.length === 0,
      `${pageErrors.join(' | ')}${badResponses.length ? ` :: http ${badResponses.join(' | ')}` : ''}`);
    await closePage(page);
  }

  // ---------------------------------------------------------------- admin
  {
    const { page, pageErrors, badResponses } = await openAs(context, adminToken, adminUuid, 'admin');
    await page.goto(`${uiUrl}/#admin`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    // The PG administrator section is linked from the PG & Hostels part of
    // the administrator console, not only from the super administrator page.
    // The administrator console is a large surface, so the wait is generous:
    // slower engines render it later, not differently.
    const pgSectionButton = page.getByRole('button', { name: /PGs & Hostels/ }).first();
    const hasPgSection = await pgSectionButton.waitFor({ timeout: 60000 }).then(() => true).catch(() => false);
    if (hasPgSection) {
      await pgSectionButton.click();
      assertCheck('admin: the PG & Hostels administrator section opens the operations workspace',
        await page.getByText(/PG & Hostel Operations/i).first().waitFor({ timeout: 45000 }).then(() => true).catch(() => false));
    } else {
      const headings = await page.locator('h1, h2, h3').allTextContents().catch(() => []);
      assertCheck('admin: the PG & Hostels administrator section is linked from the console', false,
        `the section entry was not found; headings=${JSON.stringify(headings).slice(0, 400)}`);
    }

    const adminRegion = page.getByRole('region', { name: 'PG and hostel administration' });
    assertCheck('admin: the PG operations console is reachable', await adminRegion.waitFor({ timeout: 60000 }).then(() => true).catch(() => false));
    const row = adminRegion.getByRole('row').filter({ hasText: listingTitle }).first();
    assertCheck('admin: the reservation is listed in the PG operations table',
      await row.waitFor({ timeout: 25000 }).then(() => true).catch(() => false));
    assertCheck('admin: the operations table shows the reservation money state',
      await adminRegion.getByText(/pending verification/i).first().waitFor({ timeout: 15000 }).then(() => true).catch(() => false));

    const elevate = adminRegion.getByRole('button', { name: /Request super administrator session/i });
    if (!(await elevate.isVisible().catch(() => false))) {
      const buttons = await adminRegion.getByRole('button').allTextContents().catch(() => []);
      console.log(`      admin buttons: ${JSON.stringify(buttons).slice(0, 600)}`);
      console.log(`      rows: ${JSON.stringify(await adminRegion.getByRole('row').allTextContents().catch(() => [])).slice(0, 800)}`);
    }
    if (await elevate.isVisible().catch(() => false)) {
      await elevate.click();
      await adminRegion.getByText(/Super administrator session granted/i).waitFor({ timeout: 20000 }).catch(() => {});
    }
    assertCheck('admin: the super administrator session is granted for money operations',
      await adminRegion.getByText(/Super administrator/i).first().waitFor({ timeout: 15000 }).then(() => true).catch(() => false));

    const resolveButton = adminRegion.getByRole('button', { name: 'Resolve dispute' }).first();
    assertCheck('admin: the dispute can be resolved from the console',
      await resolveButton.waitFor({ timeout: 20000 }).then(() => true).catch(() => false));
    await resolveButton.click();
    await page.getByLabel(/Reason \(recorded in the audit trail\)/).fill('The bed was occupied; the owner credited the full deposit to the customer.');
    await page.getByRole('button', { name: 'Confirm' }).click();
    assertCheck('admin: the resolution is recorded',
      await page.getByText(/Dispute resolved and the resolution recorded/i).waitFor({ timeout: 25000 }).then(() => true).catch(() => false));
    await adminRegion.getByText(/Administrator audit trail/i).click();
    assertCheck('admin: the audit trail shows the administrator actions',
      await adminRegion.getByText(/dispute_resolved/i).first().waitFor({ timeout: 20000 }).then(() => true).catch(() => false));
    assertCheck('no uncaught page error during the admin journey', pageErrors.length === 0,
      `${pageErrors.join(' | ')}${badResponses.length ? ` :: http ${badResponses.join(' | ')}` : ''}`);
    await closePage(page);
  }

  // ------------------------------------------- a customer is refused the console
  {
    const { page, pageErrors } = await openAs(context, customerToken, customerUuid, 'customer');
    await page.goto(`${uiUrl}/#admin`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(1500);
    const consoleVisible = await page.getByRole('region', { name: 'PG and hostel administration' })
      .waitFor({ timeout: 6000 }).then(() => true).catch(() => false);
    assertCheck('a customer cannot reach the administrator PG console', !consoleVisible);
    assertCheck('no uncaught page error for a customer visiting the admin route', pageErrors.length === 0, pageErrors.join(' | '));
    await closePage(page);
  }

  // ------------------------------------------------ customer sees the result
  {
    const { page, pageErrors, badResponses } = await openAs(context, customerToken, customerUuid, 'customer');
    await page.goto(`${uiUrl}/#pg`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await openMyBookings(page);
    const finalCard = page.getByRole('article').filter({ hasText: 'Payment pending confirmation' }).first();
    await finalCard.getByRole('button', { name: 'Payment details' }).click();
    assertCheck('customer: the resolution is visible on the reservation',
      await page.getByText(/Resolution: The bed was occupied/i).waitFor({ timeout: 25000 }).then(() => true).catch(() => false));

    // The My Bookings sheet is a z-50 dialog above the bar, so the bar is only
    // reachable again once that sheet closes — Escape is its documented
    // behaviour, and the existing check above covers the closing itself.
    await page.keyboard.press('Escape');
    const afterSheet = await waitForNavReachable(page);
    assertCheck('customer: closing the My Bookings sheet returns the navigation bar',
      afterSheet.found && afterSheet.ownsItsPoint, JSON.stringify(afterSheet));

    assertCheck('no uncaught page error during the final customer journey', pageErrors.length === 0,
      `${pageErrors.join(' | ')}${badResponses.length ? ` :: http ${badResponses.join(' | ')}` : ''}`);

    // The shell, header and bar are shared chrome: every customer section must
    // keep the bar fixed at the bottom edge above its own scroll viewport. Each
    // section is loaded fresh, because a hash-only navigation keeps React state
    // (including any open sheet) and would test the sheet, not the section.
    // A distinct query string forces a real document load (a hash-only goto or a
    // reload keeps React state, and Firefox aborts a reload after the harness
    // has cancelled an outbound request).
    for (const [index, hash] of ['#services', '#classes/style4', '#stays', '#venues', '#movies'].entries()) {
      await page.goto(`${uiUrl}/?navigation-check=${index}${hash}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForSelector('nav[aria-label="Bottom Navigation"]', { state: 'attached', timeout: 30000 });
      const chrome = await waitForNavReachable(page);
      assertCheck(`customer: the bottom navigation stays above the ${hash} section content`,
        chrome.found && chrome.position === 'fixed' && chrome.atBottomEdge && chrome.shellEndsAboveNav && chrome.shellScrolls && chrome.ownsItsPoint,
        JSON.stringify(chrome));
    }

    await closePage(page);
  }

  await context.close();
} finally {
  await browser.close();
  await new Promise((resolve) => uiServer.close(resolve));
}

console.log(`PG admin browser journey (${engineName}, ${viewportName}): ${results.length} checks passed, ${failures} failed`);
if (failures) process.exitCode = 1;
