import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PHONE_OTP_MAX_ATTEMPTS,
  PHONE_OTP_RESEND_COOLDOWN_MS,
  PHONE_OTP_TTL_MS,
  decideLocalPhoneOtp,
  generateOtp,
  hashOtp,
  isSixDigitOtp,
  maskPhone,
  normalizeIndianMobile,
  safeEqualHex,
} from '../src/server/phoneAuthPolicy.ts';
import { LocalPhoneOtpStore } from '../src/server/localPhoneOtp.ts';

const SECRET = 'phone-otp-test-secret';

test('normalizes the accepted Indian mobile formats and rejects everything else', () => {
  for (const value of ['9966191813', '+919966191813', '919966191813', '09966191813', '99661 91813', '+91 99661-91813']) {
    assert.equal(normalizeIndianMobile(value), '+919966191813', value);
  }
  for (const value of ['', '12345', '5966191813', '+91896619181', '99661918130', 'abc', null, undefined]) {
    assert.equal(normalizeIndianMobile(value), null, String(value));
  }
});

test('masks a phone number without exposing the full number', () => {
  assert.equal(maskPhone('+919966191813'), '+91 ******1813');
  assert.equal(maskPhone('12'), 'the registered number');
});

test('OTP codes are six digits and hashes are stable and secret-bound', () => {
  for (let index = 0; index < 50; index += 1) {
    const code = generateOtp();
    assert.equal(isSixDigitOtp(code), true);
  }
  const first = hashOtp('+919966191813', '123456', SECRET);
  assert.equal(first, hashOtp('+919966191813', '123456', SECRET));
  assert.notEqual(first, hashOtp('+919966191813', '123456', 'another-secret'));
  assert.notEqual(first, hashOtp('+919966191814', '123456', SECRET));
  assert.equal(safeEqualHex(first, first), true);
  assert.equal(safeEqualHex(first, 'not-hex'), false);
});

test('the local OTP route is dev/test, opt-in, loopback and proxy-free only', () => {
  const base = { nodeEnv: 'development', devAuthOptIn: '1', isLoopback: true, hasForwardedHeaders: false };
  assert.deepEqual(decideLocalPhoneOtp(base), { allowed: true });
  assert.equal(decideLocalPhoneOtp({ ...base, nodeEnv: 'production' }).allowed, false);
  assert.equal(decideLocalPhoneOtp({ ...base, nodeEnv: 'staging' }).allowed, false);
  assert.equal(decideLocalPhoneOtp({ ...base, nodeEnv: '' }).allowed, false);
  assert.equal(decideLocalPhoneOtp({ ...base, devAuthOptIn: '' }).allowed, false);
  assert.equal(decideLocalPhoneOtp({ ...base, hasForwardedHeaders: true }).allowed, false);
  assert.equal(decideLocalPhoneOtp({ ...base, isLoopback: false }).allowed, false);
});

test('the local store enforces cooldown, expiry, attempt limits and single use', () => {
  const store = new LocalPhoneOtpStore();
  const phone = '+919966191813';
  const now = 1_000_000;

  const first = store.request(phone, SECRET, now);
  assert.equal(first.ok, true);
  assert.equal(first.code.length, 6);

  const cooled = store.request(phone, SECRET, now + 1_000);
  assert.equal(cooled.ok, false);
  assert.equal(cooled.error, 'PHONE_OTP_COOLDOWN');

  assert.equal(store.verify(phone, '000000', SECRET, now + 2_000).error, 'PHONE_OTP_INVALID');
  const good = store.verify(phone, first.code, SECRET, now + 3_000);
  assert.deepEqual(good, { ok: true });
  assert.equal(store.verify(phone, first.code, SECRET, now + 4_000).error, 'PHONE_OTP_NOT_REQUESTED');

  const second = store.request(phone, SECRET, now + PHONE_OTP_RESEND_COOLDOWN_MS + 1);
  assert.equal(second.ok, true);
  assert.equal(store.verify(phone, second.code, SECRET, now + PHONE_OTP_RESEND_COOLDOWN_MS + PHONE_OTP_TTL_MS + 2).error, 'PHONE_OTP_EXPIRED');
});

test('the local store locks a challenge after too many wrong attempts', () => {
  const store = new LocalPhoneOtpStore();
  const phone = '+919966191814';
  const now = 5_000_000;
  const requested = store.request(phone, SECRET, now);
  assert.equal(requested.ok, true);
  for (let attempt = 0; attempt < PHONE_OTP_MAX_ATTEMPTS; attempt += 1) {
    const result = store.verify(phone, '999999', SECRET, now + 1_000 + attempt);
    assert.equal(result.ok, false);
  }
  const locked = store.verify(phone, requested.code, SECRET, now + 10_000);
  assert.equal(locked.error, 'PHONE_OTP_NOT_REQUESTED');
});

test('the hourly request cap blocks OTP flooding', () => {
  const store = new LocalPhoneOtpStore();
  const phone = '+919966191815';
  let now = 10_000_000;
  for (let request = 0; request < 5; request += 1) {
    assert.equal(store.request(phone, SECRET, now).ok, true);
    now += PHONE_OTP_RESEND_COOLDOWN_MS + 1;
  }
  const blocked = store.request(phone, SECRET, now);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.error, 'PHONE_OTP_RATE_LIMITED');
});
