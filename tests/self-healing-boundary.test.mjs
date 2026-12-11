import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { SelfHealingBoundary } from '../src/components/SelfHealingBoundary.tsx';

test('self-healing boundary reports a safe initial state', () => {
  const boundary = new SelfHealingBoundary({ moduleId: 'e2e', moduleName: 'E2E Module', children: React.createElement('div') });
  assert.equal(boundary.state.hasError, false);
  assert.equal(boundary.state.errorMsg, '');
  assert.equal(boundary.state.healCount, 0);
});

test('self-healing boundary converts a render error into an isolated module notice', () => {
  const state = SelfHealingBoundary.getDerivedStateFromError(new Error('template exploded'));
  assert.equal(state.hasError, true);
  assert.match(String(state.errorMsg), /template exploded/);
});
