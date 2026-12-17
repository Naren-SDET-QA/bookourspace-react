import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWhatsAppLink, normalizeWhatsAppPhone, whatsappHrefForPhone } from '../src/lib/contactNumbers.ts';

test('normalizes Indian WhatsApp numbers without guessing invalid recipients', () => {
  assert.equal(normalizeWhatsAppPhone('98480 12345'), '919848012345');
  assert.equal(normalizeWhatsAppPhone('+91 98480 12345'), '919848012345');
  assert.equal(normalizeWhatsAppPhone('09848012345'), '919848012345');
  assert.equal(normalizeWhatsAppPhone('not-a-phone'), null);
  assert.equal(normalizeWhatsAppPhone('123'), null);
});

test('builds encoded user-initiated enquiry and confirmation links', () => {
  const link = buildWhatsAppLink('+91 98480 12345', 'Booking enquiry: BOS-123 & dates 10/12');
  assert.equal(link, 'https://wa.me/919848012345?text=Booking%20enquiry%3A%20BOS-123%20%26%20dates%2010%2F12');
  assert.equal(buildWhatsAppLink(null, 'private customer data'), null);
});

test('legacy contact helper preserves support fallback while owner helper refuses invalid recipients', () => {
  assert.match(whatsappHrefForPhone('', 'Contact support'), /^https:\/\/wa\.me\/919966191813\?text=/);
  assert.equal(buildWhatsAppLink('000'), null);
});
