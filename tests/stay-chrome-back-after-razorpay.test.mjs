import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Razorpay cancel clears leftover overlay so hotel Back can leave stays', async () => {
  const loader = await readFile(new URL('../src/utils/razorpayLoader.ts', import.meta.url), 'utf8');
  const panel = await readFile(new URL('../src/components/StayCheckoutPanel.tsx', import.meta.url), 'utf8');
  const page = await readFile(new URL('../src/components/stay/StayCheckoutPage.tsx', import.meta.url), 'utf8');
  const airbnb = await readFile(new URL('../src/components/AirbnbIndiaExperience.tsx', import.meta.url), 'utf8');
  const hotels = await readFile(new URL('../src/components/HotelsStayExperience.tsx', import.meta.url), 'utf8');
  const trips = await readFile(new URL('../src/components/stay/StayTripsPanel.tsx', import.meta.url), 'utf8');
  const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const crafto = await readFile(new URL('../src/components/CraftoTopServicesBar.tsx', import.meta.url), 'utf8');

  assert.match(loader, /export function dismissRazorpayCheckoutOverlay/);
  assert.match(loader, /scheduleDismissRazorpayCheckoutOverlay/);
  assert.match(loader, /beginRazorpayCheckoutOverlay/);
  assert.match(loader, /endRazorpayCheckoutOverlay/);
  assert.match(loader, /installRazorpayLeftoverClickThrough/);
  assert.match(loader, /razorpayCheckoutIsOpen/);
  assert.match(loader, /STAY_CHROME_BACK_EVENT/);
  assert.match(loader, /parent !== document.body/);
  assert.match(loader, /iframe\[src\*="checkout\.razorpay\.com"\]/);

  assert.match(panel, /ondismiss:/);
  assert.match(panel, /beginRazorpayCheckoutOverlay/);
  assert.match(panel, /closeRazorpayCheckout\(\{ dismissOverlay: false \}\)/);
  assert.match(panel, /scheduleDismissRazorpayCheckoutOverlay/);
  assert.match(panel, /Payment cancelled/);
  assert.match(panel, /stayDateRangeMessage/);

  assert.match(page, /scheduleDismissRazorpayCheckoutOverlay/);
  assert.match(page, /closeCheckout/);
  assert.match(page, /aria-label="Back to stay"/);
  assert.match(page, /z-\[210\]/);

  assert.match(airbnb, /STAY_CHROME_BACK_EVENT/);
  assert.match(airbnb, /dismissRazorpayCheckoutOverlay/);
  assert.match(hotels, /STAY_CHROME_BACK_EVENT/);
  assert.match(hotels, /dismissRazorpayCheckoutOverlay/);
  assert.match(trips, /ondismiss:/);
  assert.match(trips, /beginRazorpayCheckoutOverlay/);
  assert.match(trips, /endRazorpayCheckoutOverlay/);
  assert.match(trips, /scheduleDismissRazorpayCheckoutOverlay/);

  assert.match(app, /requestStayChromeBack/);
  assert.match(app, /installRazorpayLeftoverClickThrough/);
  assert.match(app, /elevateChrome=\{activeSectionExperience === 'hotel_stay'\}/);
  assert.match(crafto, /elevateChrome \? 'z-\[200\]' : 'z-40'/);
});
