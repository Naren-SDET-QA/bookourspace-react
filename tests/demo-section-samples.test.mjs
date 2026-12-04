import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { DEMO_BOOKABLE_CARDS } from '../src/components/demoBooking/demoBookableData.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SECTIONS = ['pg', 'classes', 'venues', 'services', 'stay', 'movies'];

test('exactly one labelled demo sample exists per customer-facing section', () => {
  assert.deepEqual(Object.keys(DEMO_BOOKABLE_CARDS).sort(), [...SECTIONS].sort());

  for (const key of SECTIONS) {
    const card = DEMO_BOOKABLE_CARDS[key];
    assert.equal(card.section, key, `${key} card must declare its own section`);
    assert.match(card.title, /^Demo /, `${key} title must be clearly marked as demo data`);
    assert.match(card.sectionLabel, /\S/);
    assert.match(card.subtitle, /\S/);
    assert.match(card.meta, /Demo (Partner|Academy|Venue|Technician|Hotel|Screen)/, `${key} meta must name a demo provider`);
    assert.ok(Number.isFinite(card.price) && card.price > 0, `${key} must carry a positive price`);
    assert.match(card.priceUnit, /\S/);
    assert.match(card.image, /^https:\/\//, `${key} image must be an absolute https reference`);
    assert.match(card.slotLabel, /\S/);
    assert.match(card.defaultSlot, /\S/);
  }
});

test('demo samples are unique and cannot collide with each other', () => {
  const titles = SECTIONS.map((key) => DEMO_BOOKABLE_CARDS[key].title);
  assert.equal(new Set(titles).size, titles.length, 'demo titles must be unique');
  const images = SECTIONS.map((key) => DEMO_BOOKABLE_CARDS[key].image);
  assert.equal(new Set(images).size, images.length, 'demo images must be unique');
});

test('every customer nav section maps to a demo sample', () => {
  // UI section identifiers used by App.tsx navigation.
  const navToDemo = {
    hotel_stay: 'stay',
    stays: 'stay',
    hotels: 'stay',
    pg_hostels: 'pg',
    classes: 'classes',
    services: 'services',
    halls: 'venues',
    venues: 'venues',
    cinema: 'movies',
    movies: 'movies',
  };

  for (const [navSection, demoKey] of Object.entries(navToDemo)) {
    assert.ok(DEMO_BOOKABLE_CARDS[demoKey], `${navSection} must resolve to a demo sample`);
    assert.equal(DEMO_BOOKABLE_CARDS[demoKey].section, demoKey);
  }
});

test('demo booking never routes through a payment provider', () => {
  const card = readFileSync(path.join(ROOT, 'src/components/demoBooking/DemoBookableCard.tsx'), 'utf8');
  assert.doesNotMatch(card, /razorpay/i, 'demo booking must not open a payment flow');
  assert.doesNotMatch(card, /\/api\/(payments|pg\/payments|stays\/payments)/, 'demo booking must not call a payment endpoint');
  assert.match(card, /no payment/i, 'the demo booking must disclose that no payment is taken');
});

test('the sample catalogue is not provider inventory', () => {
  const data = readFileSync(path.join(ROOT, 'src/components/demoBooking/demoBookableData.ts'), 'utf8');
  assert.match(data, /not provider[\s*]+inventory/i);
  assert.match(data, /local demo booking only \(no payment\)/i);
});
