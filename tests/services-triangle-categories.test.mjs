import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('services cleaning category does not mix appliance repair', () => {
  const triangle = source('src/components/HomeTriangleExperience.tsx');
  const cleaningBlock = triangle.match(/cleaning:\s*\[[\s\S]*?\],\s*\n\s*painting:/);
  assert.ok(cleaningBlock, 'expected a cleaning CATEGORY_GROUPS block');
  assert.match(cleaningBlock[0], /heading: 'CLEANING'/);
  assert.match(cleaningBlock[0], /heading: 'PEST CONTROL'/);
  assert.doesNotMatch(cleaningBlock[0], /APPLIANCE REPAIR/);
  assert.doesNotMatch(cleaningBlock[0], /Microwave Repair/);
  assert.doesNotMatch(cleaningBlock[0], /Chimney Repair/);
  assert.doesNotMatch(cleaningBlock[0], /Hob Services/);
  assert.match(triangle, /appliances:\s*\[[\s\S]*heading: 'APPLIANCE REPAIR'/);
  assert.match(triangle, /Chimney Repair & Service/);
  assert.doesNotMatch(triangle, /CATEGORY_GROUPS\[activeId\] \?\? CATEGORY_GROUPS\.cleaning/);
});

test('services spotlight pills map appliance and cleaning to their own categories', () => {
  const hub = source('src/components/SuperAppBentoHomeHub.tsx');
  assert.match(hub, /label: 'AC & Appliance Pro', section: 'services', cat: 'cat-4'/);
  assert.match(hub, /label: 'Home Salon & Cleaning', section: 'services', cat: 'cat-1'/);
});
