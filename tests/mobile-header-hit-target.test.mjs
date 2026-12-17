import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const css = fs.readFileSync(`${root}/src/index.css`, 'utf8');
const logo = fs.readFileSync(`${root}/src/components/BOSBrandLogo.tsx`, 'utf8');

test('compact mobile header removes the optional verified pill from the voice hit-target row', () => {
  assert.match(logo, /bos-compact-verified-control/);
  assert.match(css, /@media \(max-width: 520px\)[\s\S]*?\.bos-compact-verified-control\s*\{[\s\S]*?display:\s*none/);
  assert.match(css, /\.bos-header-actions\s*\{[\s\S]*?position:\s*relative;[\s\S]*?z-index:\s*10/);
  assert.match(css, /\.bos-brand-identity\s*\{\s*pointer-events:\s*none/);
  assert.match(css, /\.bos-brand-actions-row\s*\{\s*pointer-events:\s*auto\s*!important/);
  assert.match(css, /\.bos-brand-actions-row \.bos-header-actions\s*\{\s*pointer-events:\s*auto/);
});
