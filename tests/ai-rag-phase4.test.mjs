import test from 'node:test';
import assert from 'node:assert/strict';
import { runMultiAgentSearch } from '../src/server/ai/multiAgentRag.ts';
import { clearConversationsForTests, updateConversation } from '../src/server/ai/conversationState.ts';

const candidates = [
  { id: 'hall-a', title: 'Vijayawada Grand Hall', sectionType: 'venues', city: 'Vijayawada', price: 180000, rating: 4.8, verified: true, published: true, capacity: 600, amenities: ['parking', 'catering'], sourceRef: 'listing:hall-a' },
  { id: 'hall-b', title: 'Vijayawada Community Hall', sectionType: 'venues', city: 'Vijayawada', price: 90000, rating: 4.2, verified: false, published: true, capacity: 300, amenities: ['parking'], sourceRef: 'listing:hall-b' },
  { id: 'hall-private', title: 'Private Hall', sectionType: 'venues', city: 'Vijayawada', price: 1000, published: false, capacity: 1000, amenities: ['parking', 'catering'] },
];

test('recommendations enforce budget, capacity and mandatory amenities', async () => {
  const result = await runMultiAgentSearch({ query: 'wedding hall in Vijayawada', filters: { city: 'Vijayawada', maxBudget: 200000, capacity: 500, mandatoryAmenities: ['parking', 'catering'] }, candidates });
  assert.deepEqual(result.recommendations.map((item) => item.listingId), ['hall-a']);
  assert.match(result.recommendations[0].whyItMatches.join(' '), /Capacity|parking/);
  assert.equal(result.comparison[0].capacity, 600);
});

test('comparison includes grounded alternatives and no fabricated values', async () => {
  const result = await runMultiAgentSearch({ query: 'hall Vijayawada', filters: { city: 'Vijayawada' }, candidates });
  assert.ok(result.comparison.some((item) => item.listingId === 'hall-b'));
  assert.equal(result.comparison.find((item) => item.listingId === 'hall-b')?.price, 90000);
  assert.equal(result.comparison.some((item) => item.listingId === 'hall-private'), false);
});

test('conversation state merges follow-up filters and isolates subjects', () => {
  clearConversationsForTests();
  const first = updateConversation({ subject: 'user-a', query: 'wedding halls Vijayawada', language: 'en', filters: { city: 'Vijayawada' } });
  const second = updateConversation({ id: first.id, subject: 'user-a', query: 'budget 200000', language: 'en', filters: { maxBudget: 200000 } });
  assert.equal(second.turns, 2);
  assert.deepEqual(second.filters, { city: 'Vijayawada', maxBudget: 200000 });
  assert.throws(() => updateConversation({ id: first.id, subject: 'user-b', query: 'show it', language: 'en', filters: {} }), /CONVERSATION_FORBIDDEN/);
});

test('Telugu clarification is explicit when essential constraints are absent', async () => {
  const result = await runMultiAgentSearch({ query: 'విజయవాడ హాల్', language: 'te', filters: { city: 'Vijayawada', capacity: 500 }, candidates: [] });
  assert.equal(result.clarifyingQuestions.length, 1);
  assert.match(result.clarifyingQuestions[0], /బడ్జెట్/);
});
