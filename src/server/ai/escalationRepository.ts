import crypto from 'node:crypto';
import type { Queryable } from './conversationRepository';

/**
 * Durable human-approval / escalation workflow.
 *
 * Only an authorised human decision route may move a request to approved or
 * rejected. There is deliberately no method here that lets an AI turn a request
 * into an approval; financial operations always require the human decision.
 */

export type EscalationStatus = 'pending' | 'approved' | 'rejected' | 'expired';

export interface EscalationRequest {
  id: string;
  userId: string;
  conversationId?: string;
  reason: string;
  summary: string;
  requestedAction: string;
  status: EscalationStatus;
  createdAt: string;
  expiresAt: string;
  decidedAt?: string;
  decidedBy?: string;
  decisionNote?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DEFAULT_EXPIRY_HOURS = 72;
const MAX_SUMMARY = 800;

/** Operations that may never be executed by AI, only by an approved human action. */
export const SENSITIVE_ACTIONS = [
  'refund',
  'payment',
  'booking_confirmation',
  'financial_adjustment',
  'account_restriction',
] as const;

export function isSensitiveAction(action: string): boolean {
  return SENSITIVE_ACTIONS.includes(String(action || '').trim().toLowerCase() as (typeof SENSITIVE_ACTIONS)[number]);
}

function toRequest(row: any): EscalationRequest {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    ...(row.conversation_id ? { conversationId: String(row.conversation_id) } : {}),
    reason: String(row.reason || ''),
    summary: String(row.summary || ''),
    requestedAction: String(row.requested_action || ''),
    status: (row.status || 'pending') as EscalationStatus,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
    expiresAt: row.expires_at ? new Date(row.expires_at).toISOString() : new Date().toISOString(),
    ...(row.decided_at ? { decidedAt: new Date(row.decided_at).toISOString() } : {}),
    ...(row.decided_by ? { decidedBy: String(row.decided_by) } : {}),
    ...(row.decision_note ? { decisionNote: String(row.decision_note) } : {}),
  };
}

export class EscalationRepository {
  private readonly pool: Queryable;

  constructor(pool: Queryable) {
    this.pool = pool;
  }

  async create(input: {
    userId: string;
    conversationId?: string;
    reason: string;
    summary?: string;
    requestedAction?: string;
    expiresInHours?: number;
  }): Promise<EscalationRequest> {
    if (!input.userId) throw new Error('ESCALATION_IDENTITY_REQUIRED');
    const reason = String(input.reason || '').trim().slice(0, 120);
    if (!reason) throw new Error('ESCALATION_REASON_REQUIRED');
    if (input.conversationId && !UUID.test(input.conversationId)) throw new Error('CONVERSATION_INVALID_ID');
    const summary = String(input.summary || '').slice(0, MAX_SUMMARY);
    const requestedAction = String(input.requestedAction || 'support').slice(0, 60);
    const hours = Math.max(1, Math.min(Number(input.expiresInHours) || DEFAULT_EXPIRY_HOURS, 24 * 14));
    const id = crypto.randomUUID();
    const inserted = await this.pool.query(
      `insert into public.ai_support_escalations
         (id, user_id, conversation_id, reason, summary, requested_action, status, expires_at)
       values ($1, $2, $3, $4, $5, $6, 'pending', now() + ($7 || ' hours')::interval)
       returning *`,
      [id, input.userId, input.conversationId || null, reason, summary, requestedAction, String(hours)],
    );
    return toRequest(inserted.rows[0]);
  }

  async get(input: { id: string; userId: string }): Promise<EscalationRequest | null> {
    if (!UUID.test(input.id)) return null;
    const result = await this.pool.query(
      `select * from public.ai_support_escalations where id = $1 and user_id = $2 limit 1`,
      [input.id, input.userId],
    );
    return result.rows[0] ? toRequest(result.rows[0]) : null;
  }

  async listForUser(userId: string, limit = 20): Promise<EscalationRequest[]> {
    const result = await this.pool.query(
      `select * from public.ai_support_escalations where user_id = $1 order by created_at desc limit $2`,
      [userId, Math.max(1, Math.min(limit, 50))],
    );
    return result.rows.map(toRequest);
  }

  async listPending(limit = 50): Promise<EscalationRequest[]> {
    const result = await this.pool.query(
      `select * from public.ai_support_escalations
        where status = 'pending' and expires_at > now()
        order by created_at asc limit $1`,
      [Math.max(1, Math.min(limit, 100))],
    );
    return result.rows.map(toRequest);
  }

  /**
   * Human decision. `decidedBy` is the authenticated administrator; only a
   * pending, unexpired request can transition.
   */
  async decide(input: {
    id: string;
    decidedBy: string;
    decision: 'approved' | 'rejected';
    note?: string;
  }): Promise<EscalationRequest> {
    if (!UUID.test(input.id)) throw new Error('ESCALATION_NOT_FOUND');
    if (!input.decidedBy) throw new Error('APPROVER_IDENTITY_REQUIRED');
    if (!['approved', 'rejected'].includes(input.decision)) throw new Error('ESCALATION_DECISION_INVALID');
    const updated = await this.pool.query(
      `update public.ai_support_escalations
          set status = $2, decided_at = now(), decided_by = $3::uuid,
              decision_note = $4, updated_at = now()
        where id = $1 and status = 'pending' and expires_at > now()
        returning *`,
      [input.id, input.decision, input.decidedBy, String(input.note || '').slice(0, 500)],
    );
    if (!updated.rows[0]) throw new Error('ESCALATION_NOT_PENDING_OR_EXPIRED');
    return toRequest(updated.rows[0]);
  }

  async expireStale(): Promise<number> {
    const result = await this.pool.query(
      `update public.ai_support_escalations
          set status = 'expired', updated_at = now()
        where status = 'pending' and expires_at <= now()
        returning id`,
    );
    return result.rows.length;
  }
}
