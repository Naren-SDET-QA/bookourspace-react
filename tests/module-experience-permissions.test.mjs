import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveCustomerModuleVisibility, isProviderModuleAssigned, canAssignProviderModule } from '../src/modules/moduleExperiencePermissions.ts';

const flags = [
  { module_key: 'hotels', is_enabled: true },
  { module_key: 'movies', is_enabled: false },
];

test('customer preference can hide an enabled module but cannot enable a disabled module', () => {
  assert.equal(resolveCustomerModuleVisibility(flags, { hotels: { enabled: false } }, 'hotels').visible, false);
  assert.equal(resolveCustomerModuleVisibility(flags, { movies: { enabled: true } }, 'movies').visible, false);
  assert.equal(resolveCustomerModuleVisibility(flags, {}, 'hotels').visible, true);
});

test('missing or unknown module flags fail closed for customers', () => {
  assert.equal(resolveCustomerModuleVisibility(null, {}, 'hotels').visible, false);
  assert.equal(resolveCustomerModuleVisibility(flags, {}, 'not-a-module').visible, false);
});

test('provider category access is an explicit allow-list', () => {
  assert.equal(isProviderModuleAssigned(['hotel_stay'], 'hotel_stay'), true);
  assert.equal(isProviderModuleAssigned(['hotel_stay'], 'venues'), false);
  assert.equal(isProviderModuleAssigned(['venues', 'movies'], 'movies'), true);
  assert.equal(isProviderModuleAssigned([], 'classes'), false);
  assert.equal(isProviderModuleAssigned(['hotel_stay'], 'not-real'), false);
});

test('provider cannot self-assign a category', () => {
  assert.equal(canAssignProviderModule(false, 'provider', 'provider'), false);
  assert.equal(canAssignProviderModule(true, 'provider', 'provider'), true);
});
