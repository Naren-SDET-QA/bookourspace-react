import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { isEmailLoginEnabled, signInWithMagicLinkOtp } from '../src/lib/supabaseClient.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLIENT = readFileSync(path.join(ROOT, 'src/lib/supabaseClient.ts'), 'utf8');
const MODAL = readFileSync(path.join(ROOT, 'src/components/SupabaseAuthModal.tsx'), 'utf8');
const ENV_EXAMPLE = readFileSync(path.join(ROOT, '.env.example'), 'utf8');
const PROD_ENV = readFileSync(path.join(ROOT, 'deploy/env.production.example'), 'utf8');
const CLOUDBUILD = readFileSync(path.join(ROOT, 'deploy/cloudrun/cloudbuild.yaml'), 'utf8');
const DOCKERFILE = readFileSync(path.join(ROOT, 'deploy/cloudrun/Dockerfile'), 'utf8');

test('email login stays disabled unless the public flag is exactly 1', async () => {
  assert.equal(isEmailLoginEnabled(undefined), false);
  assert.equal(isEmailLoginEnabled({ VITE_BOS_EMAIL_LOGIN_ENABLED: '0' }), false);
  assert.equal(isEmailLoginEnabled({ VITE_BOS_EMAIL_LOGIN_ENABLED: 'true' }), false);
  assert.equal(isEmailLoginEnabled({ VITE_BOS_EMAIL_LOGIN_ENABLED: '1' }), true);
  await assert.rejects(() => signInWithMagicLinkOtp('owner@example.com'), /disabled/i);
});

test('email login requests a Supabase magic link without creating users', () => {
  assert.match(CLIENT, /signInWithOtp\(/);
  assert.match(CLIENT, /shouldCreateUser:\s*false/);
  assert.match(CLIENT, /emailRedirectTo/);
  assert.match(CLIENT, /SUPABASE_AUTH_CALLBACK_URL/);
  assert.doesNotMatch(CLIENT, /signInWithOtp\([\s\S]{0,200}shouldCreateUser:\s*true/);
});

test('the sign-in modal shows the email form only behind the flag', () => {
  assert.match(MODAL, /isEmailLoginEnabled\(\)/);
  assert.match(MODAL, /\{emailLoginEnabled\s*&&\s*!Capacitor\.isNativePlatform\(\)\s*&&/);
  assert.match(MODAL, /signInWithMagicLinkOtp\(emailLoginEmail\)/);
  assert.match(MODAL, /type="email"/);
  assert.match(MODAL, /bos-email-login/);
});

test('the flag defaults off in env templates and the container build', () => {
  assert.match(ENV_EXAMPLE, /^VITE_BOS_EMAIL_LOGIN_ENABLED=0$/m);
  assert.match(PROD_ENV, /^VITE_BOS_EMAIL_LOGIN_ENABLED=0$/m);
  assert.match(CLOUDBUILD, /_VITE_BOS_EMAIL_LOGIN_ENABLED:\s*"0"/);
  assert.match(DOCKERFILE, /ARG VITE_BOS_EMAIL_LOGIN_ENABLED=0/);
});
