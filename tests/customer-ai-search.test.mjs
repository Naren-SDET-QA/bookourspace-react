import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const component = fs.readFileSync(new URL('../src/components/CustomerAiSearchPanel.tsx', import.meta.url), 'utf8');
const app = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');

test('customer AI panel uses the secured backend and preserves conversation context', () => {
  assert.match(component, /\/api\/ai\/multi-agent-search/);
  assert.match(component, /credentials: 'include'/);
  assert.match(component, /conversationId/);
  assert.match(component, /language: currentLang === 'te' \? 'te' : 'en'/);
  assert.match(component, /Sources:/);
});

test('customer AI panel is mounted only on non-detail home surfaces', () => {
  assert.match(app, /!listingDetailOpen && !dedicatedPageOpen && <CustomerAiSearchPanel/);
});

test('AI API requires an authenticated subject and bounds retrieval inputs', () => {
  const api = fs.readFileSync(new URL('../src/server/ai/multiAgentSearchApi.ts', import.meta.url), 'utf8');
  assert.match(api, /if \(!subject\)/);
  assert.match(api, /AUTHENTICATION_REQUIRED/);
  assert.match(api, /Math\.min\(Math\.max\(matchThreshold, 0\), 1\)/);
  assert.match(api, /Math\.min\(Math\.max\(Math\.trunc\(maxResults\), 1\), 20\)/);
});
