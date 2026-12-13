import crypto from 'node:crypto';
import type { Queryable } from './conversationRepository';

/**
 * Reliable knowledge ingestion.
 *
 * The API accepts *references* to files already stored in Supabase Storage —
 * never file bytes — validates type/size/ownership, and enqueues a durable job.
 * A worker claims queued jobs with `for update skip locked`, so retries and
 * concurrent workers cannot process the same job twice.
 */

export type IngestionStatus = 'queued' | 'processing' | 'completed' | 'failed';

export interface IngestionJob {
  id: string;
  requestedBy: string;
  sourceType: 'document' | 'listing_media';
  storagePath: string;
  mimeType: string;
  bytes: number;
  checksum: string;
  listingId?: string;
  status: IngestionStatus;
  attempts: number;
  maxAttempts: number;
  idempotencyKey: string;
  lastErrorCode?: string;
  nextAttemptAt: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/html',
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export const MAX_INGESTION_BYTES = 20 * 1024 * 1024;
const MAX_ATTEMPTS = 3;

export interface IngestionInput {
  requestedBy: string;
  sourceType?: 'document' | 'listing_media';
  storagePath?: string;
  mimeType?: string;
  bytes?: number;
  checksum?: string;
  listingId?: string;
  idempotencyKey?: string;
}

export interface IngestionValidation {
  ok: boolean;
  errors: string[];
  value?: {
    requestedBy: string;
    sourceType: 'document' | 'listing_media';
    storagePath: string;
    mimeType: string;
    bytes: number;
    checksum: string;
    listingId?: string;
    idempotencyKey: string;
  };
}

const SHA256 = /^[a-f0-9]{64}$/i;
const SAFE_PATH = /^[A-Za-z0-9][A-Za-z0-9/_.-]{3,240}$/;

/** Validate a reference-only ingestion request. No bytes/content fields allowed. */
export function validateIngestion(input: IngestionInput, options?: { ownsListing?: (listingId: string) => boolean }): IngestionValidation {
  const errors: string[] = [];
  if (!input.requestedBy) errors.push('IDENTITY_REQUIRED');
  if ('content' in input || 'base64' in (input as object) || 'bytesBody' in (input as object)) {
    errors.push('FILE_BYTES_NOT_ACCEPTED');
  }
  const sourceType = input.sourceType === 'listing_media' ? 'listing_media' : 'document';
  const storagePath = String(input.storagePath || '').trim();
  if (!storagePath || storagePath.length > 240 || !SAFE_PATH.test(storagePath) || storagePath.includes('..')) {
    errors.push('INVALID_STORAGE_PATH');
  }
  const mimeType = String(input.mimeType || '').trim().toLowerCase();
  if (!ALLOWED_MIME_TYPES.includes(mimeType as (typeof ALLOWED_MIME_TYPES)[number])) {
    errors.push('UNSUPPORTED_FILE_TYPE');
  }
  const bytes = Number(input.bytes);
  if (!Number.isFinite(bytes) || bytes <= 0 || bytes > MAX_INGESTION_BYTES) errors.push('INVALID_FILE_SIZE');
  const checksum = String(input.checksum || '').trim().toLowerCase();
  if (!SHA256.test(checksum)) errors.push('INVALID_CHECKSUM');
  const listingId = input.listingId ? String(input.listingId).trim().slice(0, 160) : undefined;
  if (sourceType === 'listing_media') {
    if (!listingId) errors.push('LISTING_REQUIRED');
    else if (options?.ownsListing && !options.ownsListing(listingId)) errors.push('LISTING_NOT_OWNED');
  }
  const idempotencyKey = String(input.idempotencyKey || '').trim().slice(0, 120);
  if (!/^[A-Za-z0-9._:-]{8,120}$/.test(idempotencyKey)) errors.push('INVALID_IDEMPOTENCY_KEY');
  if (!storagePath.startsWith(`knowledge/${input.requestedBy}/`) && sourceType === 'document') {
    errors.push('STORAGE_PATH_NOT_OWNED');
  }
  if (errors.length) return { ok: false, errors: [...new Set(errors)] };
  return {
    ok: true,
    errors: [],
    value: {
      requestedBy: input.requestedBy,
      sourceType,
      storagePath,
      mimeType,
      bytes,
      checksum,
      ...(listingId ? { listingId } : {}),
      idempotencyKey,
    },
  };
}

function toJob(row: any): IngestionJob {
  return {
    id: String(row.id),
    requestedBy: String(row.requested_by),
    sourceType: row.source_type === 'listing_media' ? 'listing_media' : 'document',
    storagePath: String(row.storage_path),
    mimeType: String(row.mime_type),
    bytes: Number(row.bytes),
    checksum: String(row.checksum),
    ...(row.listing_id ? { listingId: String(row.listing_id) } : {}),
    status: (row.status || 'queued') as IngestionStatus,
    attempts: Number(row.attempts || 0),
    maxAttempts: Number(row.max_attempts || MAX_ATTEMPTS),
    idempotencyKey: String(row.idempotency_key),
    ...(row.last_error_code ? { lastErrorCode: String(row.last_error_code) } : {}),
    nextAttemptAt: row.next_attempt_at ? new Date(row.next_attempt_at).toISOString() : new Date().toISOString(),
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
    ...(row.completed_at ? { completedAt: new Date(row.completed_at).toISOString() } : {}),
  };
}

export class KnowledgeIngestionRepository {
  private readonly pool: Queryable;

  constructor(pool: Queryable) {
    this.pool = pool;
  }

  /** Idempotent enqueue: the same user + idempotency key reuses the existing job. */
  async enqueue(value: NonNullable<IngestionValidation['value']>): Promise<{ job: IngestionJob; idempotent: boolean }> {
    const id = crypto.randomUUID();
    const inserted = await this.pool.query(
      `insert into public.ai_knowledge_ingestion_jobs
         (id, requested_by, source_type, storage_path, mime_type, bytes, checksum,
          listing_id, status, attempts, max_attempts, idempotency_key)
       values ($1, $2, $3, $4, $5, $6, $7, $8, 'queued', 0, $9, $10)
       on conflict (requested_by, idempotency_key) do nothing
       returning *`,
      [id, value.requestedBy, value.sourceType, value.storagePath, value.mimeType, value.bytes,
        value.checksum, value.listingId || null, MAX_ATTEMPTS, value.idempotencyKey],
    );
    if (inserted.rows[0]) return { job: toJob(inserted.rows[0]), idempotent: false };
    const existing = await this.pool.query(
      `select * from public.ai_knowledge_ingestion_jobs
        where requested_by = $1 and idempotency_key = $2 limit 1`,
      [value.requestedBy, value.idempotencyKey],
    );
    if (!existing.rows[0]) throw new Error('INGESTION_ENQUEUE_FAILED');
    return { job: toJob(existing.rows[0]), idempotent: true };
  }

  async get(input: { id: string; requestedBy: string }): Promise<IngestionJob | null> {
    const result = await this.pool.query(
      `select * from public.ai_knowledge_ingestion_jobs where id = $1 and requested_by = $2 limit 1`,
      [input.id, input.requestedBy],
    );
    return result.rows[0] ? toJob(result.rows[0]) : null;
  }

  async listForUser(requestedBy: string, limit = 20): Promise<IngestionJob[]> {
    const result = await this.pool.query(
      `select * from public.ai_knowledge_ingestion_jobs where requested_by = $1 order by created_at desc limit $2`,
      [requestedBy, Math.max(1, Math.min(limit, 50))],
    );
    return result.rows.map(toJob);
  }

  /** Claim one queued job atomically; workers cannot pick the same job twice. */
  async claimNext(): Promise<IngestionJob | null> {
    const result = await this.pool.query(
      `update public.ai_knowledge_ingestion_jobs
          set status = 'processing', attempts = attempts + 1, updated_at = now()
        where id = (
          select id from public.ai_knowledge_ingestion_jobs
           where (status = 'queued' or (status = 'failed' and attempts < max_attempts))
             and next_attempt_at <= now()
           order by next_attempt_at asc, created_at asc
           for update skip locked
           limit 1
        )
        returning *`,
    );
    return result.rows[0] ? toJob(result.rows[0]) : null;
  }

  async complete(id: string): Promise<void> {
    await this.pool.query(
      `update public.ai_knowledge_ingestion_jobs
          set status = 'completed', last_error_code = null, completed_at = now(), updated_at = now()
        where id = $1`,
      [id],
    );
  }

  /** Failure is retried while attempts remain, then becomes a terminal failure. */
  async fail(id: string, errorCode: string): Promise<IngestionStatus> {
    const updated = await this.pool.query(
      `update public.ai_knowledge_ingestion_jobs
          set status = case when attempts < max_attempts then 'queued' else 'failed' end,
              last_error_code = $2,
              next_attempt_at = case when attempts < max_attempts
                                     then now() + (least(300, 15 * power(2, greatest(attempts - 1, 0))) || ' seconds')::interval
                                     else next_attempt_at end,
              updated_at = now()
        where id = $1
        returning status`,
      [id, String(errorCode || 'INGESTION_FAILED').replace(/[^A-Z0-9_]/gi, '').slice(0, 60) || 'INGESTION_FAILED'],
    );
    return (updated.rows[0]?.status || 'failed') as IngestionStatus;
  }

  /**
   * Recovery for interrupted workers: a job stuck in `processing` beyond the
   * lease window returns to `queued` (the claim is atomic, so no duplicate can
   * exist while a live worker holds it).
   */
  async recoverStaleProcessing(olderThanMinutes = 15): Promise<number> {
    const result = await this.pool.query(
      `update public.ai_knowledge_ingestion_jobs
          set status = 'queued', last_error_code = 'WORKER_INTERRUPTED', updated_at = now()
        where status = 'processing'
          and updated_at < now() - ($1 || ' minutes')::interval
        returning id`,
      [String(Math.max(1, Math.min(olderThanMinutes, 24 * 60)))],
    );
    return result.rows.length;
  }

  /** Operational snapshot without exposing file paths or identities. */
  async statusSnapshot(): Promise<Record<string, number>> {
    const result = await this.pool.query(
      `select status, count(*)::int as count from public.ai_knowledge_ingestion_jobs group by status`,
    );
    const snapshot: Record<string, number> = { queued: 0, processing: 0, completed: 0, failed: 0 };
    for (const row of result.rows) snapshot[String(row.status)] = Number(row.count || 0);
    return snapshot;
  }

  async cleanupCompleted(olderThanDays = 30): Promise<number> {
    const result = await this.pool.query(
      `delete from public.ai_knowledge_ingestion_jobs
        where status = 'completed' and completed_at < now() - ($1 || ' days')::interval
        returning id`,
      [String(Math.max(1, Math.min(olderThanDays, 365)))],
    );
    return result.rows.length;
  }
}
