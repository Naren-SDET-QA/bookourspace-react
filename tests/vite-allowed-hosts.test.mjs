import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { resolveViteAllowedHosts } from '../src/server/viteAllowedHosts.ts';

test('empty env adds no extra Vite hosts (localhost and IPs stay on Vite defaults)', () => {
  assert.deepEqual(resolveViteAllowedHosts({}), []);
  assert.deepEqual(resolveViteAllowedHosts({ BOS_VITE_ALLOWED_HOSTS: '' }), []);
  assert.deepEqual(resolveViteAllowedHosts({ BOS_VITE_ALLOWED_HOSTS: '   ' }), []);
});

test('only exact FQDN hostnames from BOS_VITE_ALLOWED_HOSTS are accepted', () => {
  assert.deepEqual(
    resolveViteAllowedHosts({
      BOS_VITE_ALLOWED_HOSTS: 'preview-abc123.trycloudflare.com',
    }),
    ['preview-abc123.trycloudflare.com'],
  );
  assert.deepEqual(
    resolveViteAllowedHosts({
      BOS_VITE_ALLOWED_HOSTS: 'One.Example.com, two.example.com, one.example.com',
    }),
    ['one.example.com', 'two.example.com'],
  );
});

test('wildcards, booleans, URLs, and suffix domains are rejected', () => {
  for (const rejected of [
    'true',
    '*',
    'all',
    '.trycloudflare.com',
    'https://preview.trycloudflare.com',
    'preview.trycloudflare.com:443',
    'preview.trycloudflare.com/path',
    'not a host',
    'localhost',
  ]) {
    assert.deepEqual(resolveViteAllowedHosts({ BOS_VITE_ALLOWED_HOSTS: rejected }), [], rejected);
  }
});

test('vite.config and the Express Vite server wire the allowlist and bind 0.0.0.0', async () => {
  const viteConfig = await readFile(new URL('../vite.config.ts', import.meta.url), 'utf8');
  const serverSource = await readFile(new URL('../server.ts', import.meta.url), 'utf8');

  assert.match(viteConfig, /resolveViteAllowedHosts/);
  assert.match(viteConfig, /host:\s*['"]0\.0\.0\.0['"]/);
  assert.doesNotMatch(viteConfig, /allowedHosts:\s*true/);
  assert.doesNotMatch(viteConfig, /allowedHosts:\s*['"]\.trycloudflare\.com['"]/);

  assert.match(serverSource, /resolveViteAllowedHosts/);
  assert.match(serverSource, /allowedHosts:\s*resolveViteAllowedHosts\(process\.env\)/);
  assert.match(serverSource, /httpServer\.listen\(PORT, '0\.0\.0\.0'/);
  assert.doesNotMatch(serverSource, /allowedHosts:\s*true/);
});
