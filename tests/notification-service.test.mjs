import test from 'node:test';
import assert from 'node:assert/strict';
import { dispatchNotificationEvent, planNotificationChannels } from '../src/server/notificationService.ts';

test('notification policy requires consent and never auto-authorizes WhatsApp', () => {
  assert.deepEqual(planNotificationChannels({ consentedChannels: ['email', 'whatsapp'] }).channels, ['email']);
  assert.deepEqual(planNotificationChannels({ consentedChannels: ['email', 'whatsapp'], userRequestedWhatsApp: true }).channels, ['email', 'whatsapp']);
  assert.deepEqual(planNotificationChannels({ consentedChannels: ['email'], enabledChannels: { email: false } }).channels, []);
});

const base = {
  idempotencyKey: 'booking-confirmed:BOS-1',
  template: 'booking_confirmation',
  recipientUserId: 'user-1',
  recipientEmail: 'guest@example.com',
  recipientPhone: '+91 98480 12345',
  title: 'Booking confirmed',
  message: 'Booking BOS-1 confirmed',
  reference: 'BOS-1',
};

test('notification service isolates channels and returns an explicit WhatsApp draft', async () => {
  const seen = new Set();
  const created = [];
  const result = await dispatchNotificationEvent(base, {
    seen,
    createInApp: (event) => created.push(event.idempotencyKey),
    environment: { BOS_TRANSACTIONAL_EMAIL_PROVIDER: 'none' },
  });
  assert.equal(result.duplicate, false);
  assert.equal(result.inApp, 'created');
  assert.equal(result.email.error, 'MAIL_UNAVAILABLE');
  assert.equal(result.whatsappLink, 'https://wa.me/919848012345?text=Booking%20BOS-1%20confirmed');
  assert.deepEqual(created, ['booking-confirmed:BOS-1']);
});

test('notification service prevents duplicate event fan-out', async () => {
  const seen = new Set();
  const first = await dispatchNotificationEvent(base, { seen });
  const second = await dispatchNotificationEvent(base, { seen });
  assert.equal(first.duplicate, false);
  assert.equal(second.duplicate, true);
  assert.equal(second.whatsappLink, null);
});
