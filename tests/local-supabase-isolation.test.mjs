import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PRODUCTION_SUPABASE_PROJECT_REF, resolveSupabaseConfig, resolveSupabaseEnvironment } from '../src/lib/supabaseConfig.ts';

const publicKey = 'sb_publishable_abcdefghijklmnopqrstuv_ABCDEFGH';
const hosted = `https://${PRODUCTION_SUPABASE_PROJECT_REF}.supabase.co`;

test('local mode rejects the production Supabase target and disables the client', () => {
  const resolved = resolveSupabaseConfig({ url: hosted, projectId: PRODUCTION_SUPABASE_PROJECT_REF, developmentProjectId: PRODUCTION_SUPABASE_PROJECT_REF, publishableKey: publicKey, localMode: true });
  assert.equal(resolved.isConfigured, false);
  assert.equal(resolved.projectUrl, '');
  assert.match(resolved.errors.join(' '), /LOCAL_SUPABASE_PRODUCTION_TARGET_REJECTED/);
});

test('production network boundary is never opened by rejected local configuration', async () => {
  let productionCalls = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => { if (String(input).includes(hosted)) productionCalls += 1; throw new Error('network interception'); };
  try {
    const resolved = resolveSupabaseConfig({ url: hosted, projectId: PRODUCTION_SUPABASE_PROJECT_REF, developmentProjectId: PRODUCTION_SUPABASE_PROJECT_REF, publishableKey: publicKey, localMode: true });
    assert.equal(resolved.isConfigured, false);
    if (resolved.isConfigured) await fetch(`${hosted}/auth/v1/user`);
    assert.equal(productionCalls, 0);
  } finally { globalThis.fetch = originalFetch; }
});

test('local loopback Supabase is accepted when explicitly configured', () => {
  const resolved = resolveSupabaseConfig({ url: 'http://127.0.0.1:54321', projectId: 'local', developmentProjectId: 'local', publishableKey: publicKey, localMode: true });
  assert.equal(resolved.isConfigured, true);
  assert.equal(resolved.projectId, 'local');
});

test('missing local Supabase fails closed without a fallback target', () => {
  const resolved = resolveSupabaseEnvironment({ DEV: true, MODE: 'development' });
  assert.equal(resolved.isConfigured, false);
  assert.equal(resolved.projectUrl, '');
});

test('production resolution is unchanged for an explicit production build', () => {
  const resolved = resolveSupabaseEnvironment({ MODE: 'production', DEV: false, VITE_SUPABASE_URL: hosted, VITE_SUPABASE_PROJECT_ID: PRODUCTION_SUPABASE_PROJECT_REF, VITE_SUPABASE_DEVELOPMENT_PROJECT_ID: PRODUCTION_SUPABASE_PROJECT_REF, VITE_SUPABASE_PUBLISHABLE_KEY: publicKey });
  assert.equal(resolved.isConfigured, true);
  assert.equal(resolved.projectId, PRODUCTION_SUPABASE_PROJECT_REF);
});
