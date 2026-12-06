import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const adsView = fs.readFileSync(
  new URL('../supabase/migrations/20261130120000_advertisement_campaigns.sql', import.meta.url),
  'utf8',
);
const invoker = fs.readFileSync(
  new URL('../supabase/migrations/20261204120000_ad_public_projection_security_invoker.sql', import.meta.url),
  'utf8',
);
const provider = fs.readFileSync(
  new URL('../supabase/migrations/20261105102436_public_provider_profile_projection.sql', import.meta.url),
  'utf8',
);

test('public provider profile view is created as security_invoker', () => {
  assert.match(provider, /create or replace view public\.public_provider_profiles/i);
  assert.match(provider, /security_invoker\s*=\s*true/i);
});

test('advertisement projection is rebuilt as security_invoker without widening grants', () => {
  assert.match(adsView, /create or replace view public\.ad_public_projection/i);
  assert.doesNotMatch(adsView, /security_invoker/i);
  assert.match(invoker, /security_invoker\s*=\s*true/i);
  assert.match(invoker, /security_barrier\s*=\s*true/i);
  assert.doesNotMatch(invoker, /grant\s+|revoke\s+/i);
});
