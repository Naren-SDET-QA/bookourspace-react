import crypto from 'node:crypto';

export interface ConversationState {
  id: string;
  subject: string;
  language: 'en' | 'te';
  query: string;
  filters: Record<string, unknown>;
  turns: number;
  updatedAt: number;
}

const TTL_MS = 30 * 60 * 1000;
const MAX_CONVERSATIONS = 1000;
const store = new Map<string, ConversationState>();

function clean(value: unknown): string {
  return String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 800);
}

export function updateConversation(input: { id?: string; subject: string; query: string; language: 'en' | 'te'; filters: Record<string, unknown> }): ConversationState {
  const now = Date.now();
  for (const [id, state] of store) if (now - state.updatedAt > TTL_MS) store.delete(id);
  const existing = input.id ? store.get(input.id) : undefined;
  if (existing && existing.subject !== input.subject) throw new Error('CONVERSATION_FORBIDDEN');
  const state: ConversationState = existing ?? { id: crypto.randomUUID(), subject: input.subject, language: input.language, query: '', filters: {}, turns: 0, updatedAt: now };
  state.query = clean(input.query);
  state.language = input.language;
  state.filters = { ...state.filters, ...input.filters };
  state.turns += 1;
  state.updatedAt = now;
  store.set(state.id, state);
  while (store.size > MAX_CONVERSATIONS) store.delete(store.keys().next().value!);
  return { ...state, filters: { ...state.filters } };
}

export function clearConversationsForTests(): void { store.clear(); }
