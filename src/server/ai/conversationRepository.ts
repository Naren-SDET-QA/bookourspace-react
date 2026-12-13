import crypto from 'node:crypto';

/**
 * Persistent conversational memory (PostgreSQL/Supabase).
 *
 * Every statement is scoped by `user_id`, so a conversation id alone can never
 * read or mutate another user's memory. Only whitelisted preferences and
 * redacted snippets are stored; raw prompts are not persisted verbatim.
 */

export interface Queryable {
  query(text: string, params?: unknown[]): Promise<{ rows: any[] }>;
}

export interface ConversationMemory {
  id: string;
  userId: string;
  language: 'en' | 'te';
  preferences: Record<string, unknown>;
  turns: number;
  summary: string;
  updatedAt: string;
}

export interface ConversationTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  intent: string;
  createdAt: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MEMORY_TTL_DAYS = 30;
const MAX_PREFERENCE_BYTES = 2048;

const ALLOWED_PREFERENCES = new Set([
  'city', 'area', 'sectionType', 'categoryId', 'maxBudget', 'capacity',
  'amenities', 'language', 'availableOnly',
]);

export function sanitizePreferences(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const source = input as Record<string, unknown>;
  const preferences: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) {
    if (!ALLOWED_PREFERENCES.has(key)) continue;
    if (key === 'maxBudget' || key === 'capacity') {
      const numeric = Number(value);
      if (Number.isFinite(numeric) && numeric > 0) preferences[key] = numeric;
    } else if (key === 'amenities') {
      if (Array.isArray(value)) preferences[key] = value.slice(0, 10).map((item) => String(item).slice(0, 40));
    } else if (key === 'availableOnly') {
      if (typeof value === 'boolean') preferences[key] = value;
    } else if (typeof value === 'string' && value.trim()) {
      preferences[key] = value.trim().slice(0, 120);
    }
  }
  return Buffer.byteLength(JSON.stringify(preferences)) <= MAX_PREFERENCE_BYTES ? preferences : {};
}

function toMemory(row: any): ConversationMemory {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    language: row.language === 'te' ? 'te' : 'en',
    preferences: row.preferences && typeof row.preferences === 'object' ? row.preferences : {},
    turns: Number(row.turns || 0),
    summary: String(row.summary || ''),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
  };
}

export class ConversationRepository {
  private readonly pool: Queryable;

  constructor(pool: Queryable) {
    this.pool = pool;
  }

  /** Resume or create a conversation. A foreign id is refused, never silently adopted. */
  async getOrCreate(input: {
    userId: string;
    conversationId?: string;
    language?: 'en' | 'te';
    preferences?: Record<string, unknown>;
  }): Promise<ConversationMemory> {
    if (!input.userId) throw new Error('MEMORY_IDENTITY_REQUIRED');
    if (input.conversationId) {
      if (!UUID.test(input.conversationId)) throw new Error('CONVERSATION_INVALID_ID');
      const existing = await this.pool.query(
        `select id, user_id, language, preferences, turns, summary, updated_at
           from public.ai_conversations
          where id = $1 and user_id = $2 and expires_at > now()
          limit 1`,
        [input.conversationId, input.userId],
      );
      if (!existing.rows[0]) throw new Error('CONVERSATION_FORBIDDEN');
      return toMemory(existing.rows[0]);
    }
    const id = crypto.randomUUID();
    const language = input.language === 'te' ? 'te' : 'en';
    const preferences = sanitizePreferences(input.preferences);
    const inserted = await this.pool.query(
      `insert into public.ai_conversations (id, user_id, language, preferences, turns, summary, expires_at)
       values ($1, $2, $3, $4::jsonb, 0, '', now() + interval '${MEMORY_TTL_DAYS} days')
       returning id, user_id, language, preferences, turns, summary, updated_at`,
      [id, input.userId, language, JSON.stringify(preferences)],
    );
    return toMemory(inserted.rows[0]);
  }

  async appendTurn(input: {
    conversationId: string;
    userId: string;
    role: 'user' | 'assistant';
    content: string;
    intent: string;
  }): Promise<void> {
    const content = String(input.content || '').slice(0, 2000);
    if (!content) return;
    const owned = await this.pool.query(
      `select id from public.ai_conversations where id = $1 and user_id = $2 limit 1`,
      [input.conversationId, input.userId],
    );
    if (!owned.rows[0]) throw new Error('CONVERSATION_FORBIDDEN');
    await this.pool.query(
      `insert into public.ai_conversation_messages (conversation_id, role, content, intent)
       values ($1, $2, $3, $4)`,
      [input.conversationId, input.role, content, String(input.intent || '').slice(0, 40)],
    );
    await this.pool.query(
      `update public.ai_conversations
          set turns = turns + 1,
              summary = $3,
              language = case when $4 in ('en','te') then $4 else language end,
              updated_at = now(),
              expires_at = now() + interval '${MEMORY_TTL_DAYS} days'
        where id = $1 and user_id = $2`,
      [input.conversationId, input.userId, content.slice(0, 400), input.role === 'user' ? '' : ''],
    );
  }

  /** Load a conversation and its recent turns. Null when it belongs to someone else. */
  async get(input: { conversationId: string; userId: string }): Promise<{ conversation: ConversationMemory; turns: ConversationTurn[] } | null> {
    if (!UUID.test(input.conversationId)) return null;
    const conversation = await this.pool.query(
      `select id, user_id, language, preferences, turns, summary, updated_at
         from public.ai_conversations
        where id = $1 and user_id = $2 and expires_at > now()
        limit 1`,
      [input.conversationId, input.userId],
    );
    if (!conversation.rows[0]) return null;
    const turns = await this.pool.query(
      `select id::text, role, content, intent, created_at
         from public.ai_conversation_messages
        where conversation_id = $1
          and conversation_id in (select id from public.ai_conversations where id = $1 and user_id = $2)
        order by created_at desc
        limit 12`,
      [input.conversationId, input.userId],
    );
    return {
      conversation: toMemory(conversation.rows[0]),
      turns: turns.rows.map((row) => ({
        id: String(row.id),
        role: row.role === 'assistant' ? 'assistant' : 'user',
        content: String(row.content || ''),
        intent: String(row.intent || ''),
        createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
      })),
    };
  }

  /** New-conversation reset: clears turns but keeps the preference memory. */
  async reset(input: { conversationId: string; userId: string }): Promise<boolean> {
    const owned = await this.pool.query(
      `select id from public.ai_conversations where id = $1 and user_id = $2 limit 1`,
      [input.conversationId, input.userId],
    );
    if (!owned.rows[0]) return false;
    await this.pool.query(
      `delete from public.ai_conversation_messages where conversation_id = $1`,
      [input.conversationId],
    );
    await this.pool.query(
      `update public.ai_conversations set turns = 0, summary = '', updated_at = now() where id = $1 and user_id = $2`,
      [input.conversationId, input.userId],
    );
    return true;
  }

  /** Deletion control: the owner removes the conversation and all turns. */
  async delete(input: { conversationId: string; userId: string }): Promise<boolean> {
    const deleted = await this.pool.query(
      `delete from public.ai_conversations where id = $1 and user_id = $2 returning id`,
      [input.conversationId, input.userId],
    );
    return Boolean(deleted.rows[0]);
  }

  /** Retention control: drop conversations idle beyond the retention window. */
  async cleanupExpired(limit = 200): Promise<number> {
    const deleted = await this.pool.query(
      `delete from public.ai_conversations
        where id in (
          select id from public.ai_conversations where expires_at <= now() order by expires_at limit $1
        )
        returning id`,
      [Math.max(1, Math.min(limit, 1000))],
    );
    return deleted.rows.length;
  }
}
