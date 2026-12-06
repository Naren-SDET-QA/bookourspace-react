#!/usr/bin/env node
/**
 * Provider configuration preflight — offline, secret-free.
 *
 * Answers "is this environment configured so a release can *attempt* Razorpay,
 * Google OAuth, Google Maps and transactional email?" without contacting any
 * provider, reading any file, or printing any value. It reports variable names
 * and statuses only.
 *
 * Usage: node scripts/provider-config-preflight.mjs [--strict]
 * Exit: 0 report (default), 1 when --strict and a required provider fails.
 */

const RAZORPAY_KEY = /^rzp_(test|live)_[A-Za-z0-9]+$/;
const GOOGLE_CLIENT_ID = /\.apps\.googleusercontent\.com$/i;
const EMAIL_PROVIDERS = new Set(['none', 'resend']);

const present = (env, name) => typeof env[name] === 'string' && env[name].trim() !== '';

/**
 * Pure evaluation so tests can exercise every branch without touching process
 * state. Returns one entry per provider with a status and reasons (no values).
 */
export function evaluateProviders(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const results = [];

  // Razorpay -----------------------------------------------------------------
  {
    const keyId = (env.RAZORPAY_KEY_ID || '').trim();
    const reasons = [];
    let status = 'NOT_CONFIGURED';

    if (keyId || present(env, 'RAZORPAY_KEY_SECRET')) {
      if (!RAZORPAY_KEY.test(keyId)) reasons.push('RAZORPAY_KEY_ID is missing or not rzp_test_/rzp_live_ format');
      if (!present(env, 'RAZORPAY_KEY_SECRET')) reasons.push('RAZORPAY_KEY_SECRET is missing');
      if (!present(env, 'RAZORPAY_WEBHOOK_SECRET')) reasons.push('RAZORPAY_WEBHOOK_SECRET is missing');
      const isLiveKey = keyId.startsWith('rzp_live_');
      if (production && keyId.startsWith('rzp_test_')) reasons.push('a test key cannot be used in production');
      if (!production && isLiveKey) reasons.push('a live key is configured outside production');

      if (reasons.length === 0) status = 'PASS';
      else status = reasons.some((r) => /test key cannot|live key/.test(r)) ? 'FAIL' : 'FAIL';
    }

    results.push({ provider: 'razorpay', status, reasons });
  }

  // Google OAuth -------------------------------------------------------------
  {
    const clientId = (env.GOOGLE_CLIENT_ID || '').trim();
    const viteClientId = (env.VITE_GOOGLE_CLIENT_ID || '').trim();
    const reasons = [];
    let status = 'NOT_CONFIGURED';

    if (clientId || viteClientId) {
      if (!GOOGLE_CLIENT_ID.test(clientId)) reasons.push('GOOGLE_CLIENT_ID is missing or malformed');
      if (clientId && viteClientId && clientId !== viteClientId) reasons.push('VITE_GOOGLE_CLIENT_ID differs from GOOGLE_CLIENT_ID');
      if (viteClientId && !clientId) reasons.push('VITE_GOOGLE_CLIENT_ID is set without GOOGLE_CLIENT_ID');
      if (!present(env, 'GOOGLE_CLIENT_SECRET')) reasons.push('GOOGLE_CLIENT_SECRET is missing');
      status = reasons.length === 0 ? 'PASS' : 'FAIL';
    }

    results.push({ provider: 'google-oauth', status, reasons });
  }

  // Google Maps --------------------------------------------------------------
  {
    const key = present(env, 'GOOGLE_MAPS_PLACES_API_KEY');
    const termsReady = (env.BOS_GOOGLE_MAPS_TERMS_READY || '').toLowerCase() === 'true';
    const reasons = [];
    let status = 'NOT_CONFIGURED';

    if (key || termsReady) {
      if (!key) reasons.push('GOOGLE_MAPS_PLACES_API_KEY is missing');
      if (!termsReady) reasons.push('BOS_GOOGLE_MAPS_TERMS_READY must be true before Maps is enabled');
      status = reasons.length === 0 ? 'PASS' : 'BLOCKED';
    }

    results.push({ provider: 'google-maps', status, reasons });
  }

  // Transactional email ------------------------------------------------------
  {
    const provider = (env.BOS_TRANSACTIONAL_EMAIL_PROVIDER || 'none').trim().toLowerCase();
    const reasons = [];
    let status = 'PASS';

    if (!EMAIL_PROVIDERS.has(provider)) {
      reasons.push('BOS_TRANSACTIONAL_EMAIL_PROVIDER must be none or resend');
      status = 'FAIL';
    } else if (provider === 'resend' && !present(env, 'RESEND_API_KEY')) {
      reasons.push('RESEND_API_KEY is missing for provider=resend');
      status = 'FAIL';
    }

    results.push({ provider: 'transactional-email', status, reasons });
  }

  return results;
}

export function summarize(results) {
  const counts = { PASS: 0, FAIL: 0, BLOCKED: 0, NOT_CONFIGURED: 0 };
  for (const result of results) counts[result.status] += 1;
  return counts;
}

function main(argv) {
  const strict = argv.includes('--strict');
  const results = evaluateProviders(process.env);
  const counts = summarize(results);

  for (const result of results) {
    const suffix = result.reasons.length ? ` (${result.reasons.join('; ')})` : '';
    console.log(`${result.provider.padEnd(20)} ${result.status}${suffix}`);
  }
  console.log(`summary: PASS=${counts.PASS} FAIL=${counts.FAIL} BLOCKED=${counts.BLOCKED} NOT_CONFIGURED=${counts.NOT_CONFIGURED}`);

  if (strict && counts.FAIL > 0) process.exit(1);
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) main(process.argv.slice(2));
