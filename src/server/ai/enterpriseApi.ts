import type express from 'express';
import type { Pool } from 'pg';
import { ConversationRepository } from './conversationRepository.ts';
import { EscalationRepository, isSensitiveAction } from './escalationRepository.ts';
import {
  ALLOWED_MIME_TYPES,
  KnowledgeIngestionRepository,
  MAX_INGESTION_BYTES,
  validateIngestion,
} from './knowledgeIngestion.ts';
import { getAiMetrics } from './observability.ts';
import { getIngestionWorkerMetrics, type KnowledgeIngestionWorker } from './ingestionWorker.ts';
import { redactPii } from './guardrails.ts';

/**
 * Enterprise AI administration API: persistent memory controls, human
 * escalation/approvals, knowledge-ingestion jobs and operational metrics.
 *
 * Every route authenticates first. Memory and escalation reads are scoped to the
 * authenticated subject; decisions and metrics require an administrator.
 */

export interface EnterpriseAiApiDeps {
  pool?: Pool;
  conversations?: ConversationRepository;
  escalations?: EscalationRepository;
  ingestion?: KnowledgeIngestionRepository;
  worker?: KnowledgeIngestionWorker;
  resolveSubject?: (req: express.Request) => string | null;
  isAdmin?: (req: express.Request) => Promise<boolean> | boolean;
  isListingOwner?: (subject: string, listingId: string) => Promise<boolean>;
}

function fail(res: express.Response, status: number, error: string): void {
  res.status(status).json({ ok: false, error });
}

function isInfrastructureError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : '';
  return /relation .* does not exist|does not exist|ECONNREFUSED|ENOTFOUND|connection (?:terminated|refused)|timeout|DATABASE|POSTGRES/i.test(message);
}

function safeMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  if (/CONVERSATION_FORBIDDEN|FORBIDDEN|ADMIN_REQUIRED/.test(message)) return 'FORBIDDEN';
  if (/NOT_FOUND|NOT_PENDING/.test(message)) return 'NOT_FOUND_OR_NOT_PENDING';
  if (/INVALID|REQUIRED/.test(message)) return 'INVALID_REQUEST';
  return 'AI_ENTERPRISE_UNAVAILABLE';
}

export function registerEnterpriseAiApi(app: express.Express, deps: EnterpriseAiApiDeps): void {
  const subjectOf = (req: express.Request) => deps.resolveSubject?.(req) ?? null;

  app.get('/api/ai/metrics', async (req, res) => {
    const subject = subjectOf(req);
    if (!subject) return fail(res, 401, 'AUTHENTICATION_REQUIRED');
    if (!deps.isAdmin || !(await deps.isAdmin(req))) return fail(res, 403, 'ADMIN_REQUIRED');
    const { metrics, recent } = getAiMetrics();
    res.json({ ok: true, metrics, recent: recent.slice(-50) });
  });

  app.get('/api/ai/conversations/:id', async (req, res) => {
    const subject = subjectOf(req);
    if (!subject) return fail(res, 401, 'AUTHENTICATION_REQUIRED');
    if (!deps.conversations) return fail(res, 503, 'AI_MEMORY_UNAVAILABLE');
    try {
      const memory = await deps.conversations.get({ conversationId: String(req.params.id), userId: subject });
      if (!memory) return fail(res, 404, 'CONVERSATION_NOT_FOUND');
      res.json({ ok: true, ...memory });
    } catch {
      fail(res, 503, 'AI_MEMORY_UNAVAILABLE');
    }
  });

  app.post('/api/ai/conversations/:id/reset', async (req, res) => {
    const subject = subjectOf(req);
    if (!subject) return fail(res, 401, 'AUTHENTICATION_REQUIRED');
    if (!deps.conversations) return fail(res, 503, 'AI_MEMORY_UNAVAILABLE');
    try {
      const reset = await deps.conversations.reset({ conversationId: String(req.params.id), userId: subject });
      if (!reset) return fail(res, 404, 'CONVERSATION_NOT_FOUND');
      res.json({ ok: true, reset: true });
    } catch {
      fail(res, 503, 'AI_MEMORY_UNAVAILABLE');
    }
  });

  app.delete('/api/ai/conversations/:id', async (req, res) => {
    const subject = subjectOf(req);
    if (!subject) return fail(res, 401, 'AUTHENTICATION_REQUIRED');
    if (!deps.conversations) return fail(res, 503, 'AI_MEMORY_UNAVAILABLE');
    try {
      const deleted = await deps.conversations.delete({ conversationId: String(req.params.id), userId: subject });
      if (!deleted) return fail(res, 404, 'CONVERSATION_NOT_FOUND');
      res.json({ ok: true, deleted: true });
    } catch {
      fail(res, 503, 'AI_MEMORY_UNAVAILABLE');
    }
  });

  app.post('/api/ai/escalations', async (req, res) => {
    const subject = subjectOf(req);
    if (!subject) return fail(res, 401, 'AUTHENTICATION_REQUIRED');
    if (!deps.escalations) return fail(res, 503, 'AI_ESCALATION_UNAVAILABLE');
    const reason = String(req.body?.reason || '').trim();
    const summary = redactPii(String(req.body?.summary || '')).slice(0, 800);
    const requestedAction = String(req.body?.requestedAction || 'support').slice(0, 60);
    if (reason.length < 3) return fail(res, 400, 'ESCALATION_REASON_REQUIRED');
    try {
      const escalation = await deps.escalations.create({
        userId: subject,
        conversationId: typeof req.body?.conversationId === 'string' ? req.body.conversationId : undefined,
        reason,
        summary,
        requestedAction,
      });
      res.status(201).json({ ok: true, escalation, requiresHumanApproval: isSensitiveAction(requestedAction) });
    } catch (error) {
      if (isInfrastructureError(error)) return fail(res, 503, 'AI_ESCALATION_UNAVAILABLE');
      fail(res, 400, 'ESCALATION_NOT_CREATED');
    }
  });

  app.get('/api/ai/escalations', async (req, res) => {
    const subject = subjectOf(req);
    if (!subject) return fail(res, 401, 'AUTHENTICATION_REQUIRED');
    if (!deps.escalations) return fail(res, 503, 'AI_ESCALATION_UNAVAILABLE');
    try {
      const admin = deps.isAdmin ? await deps.isAdmin(req) : false;
      if (admin && String(req.query.pending || '') === '1') {
        const pending = await deps.escalations.listPending(50);
        res.json({ ok: true, pending, mode: 'admin' });
        return;
      }
      const escalations = await deps.escalations.listForUser(subject, 20);
      res.json({ ok: true, escalations, mode: 'user' });
    } catch {
      fail(res, 503, 'AI_ESCALATION_UNAVAILABLE');
    }
  });

  app.post('/api/ai/escalations/:id/decision', async (req, res) => {
    const subject = subjectOf(req);
    if (!subject) return fail(res, 401, 'AUTHENTICATION_REQUIRED');
    if (!deps.isAdmin || !(await deps.isAdmin(req))) return fail(res, 403, 'ADMIN_REQUIRED');
    if (!deps.escalations) return fail(res, 503, 'AI_ESCALATION_UNAVAILABLE');
    const decision = String(req.body?.decision || '');
    if (decision !== 'approved' && decision !== 'rejected') return fail(res, 400, 'ESCALATION_DECISION_INVALID');
    try {
      const escalation = await deps.escalations.decide({
        id: String(req.params.id),
        decidedBy: subject,
        decision,
        note: redactPii(String(req.body?.note || '')).slice(0, 500),
      });
      res.json({ ok: true, escalation });
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message === 'ESCALATION_NOT_PENDING_OR_EXPIRED' || message === 'ESCALATION_NOT_FOUND') {
        return fail(res, 409, 'ESCALATION_NOT_PENDING_OR_EXPIRED');
      }
      if (isInfrastructureError(error)) return fail(res, 503, 'AI_ESCALATION_UNAVAILABLE');
      fail(res, 400, 'ESCALATION_DECISION_FAILED');
    }
  });

  app.post('/api/ai/escalations/expire', async (req, res) => {
    const subject = subjectOf(req);
    if (!subject) return fail(res, 401, 'AUTHENTICATION_REQUIRED');
    if (!deps.isAdmin || !(await deps.isAdmin(req))) return fail(res, 403, 'ADMIN_REQUIRED');
    if (!deps.escalations) return fail(res, 503, 'AI_ESCALATION_UNAVAILABLE');
    try {
      const expired = await deps.escalations.expireStale();
      res.json({ ok: true, expired });
    } catch {
      fail(res, 503, 'AI_ESCALATION_UNAVAILABLE');
    }
  });

  app.post('/api/ai/knowledge/ingest', async (req, res) => {
    const subject = subjectOf(req);
    if (!subject) return fail(res, 401, 'AUTHENTICATION_REQUIRED');
    if (!deps.ingestion) return fail(res, 503, 'AI_INGESTION_UNAVAILABLE');
    const ownsListing = deps.isListingOwner
      ? async (listingId: string) => deps.isListingOwner!(subject, listingId)
      : undefined;
    const listingOwnership: Record<string, boolean> = {};
    const ownershipCheck = (listingId: string) => listingOwnership[listingId] === true;
    if (ownsListing) {
      const listingId = typeof req.body?.listingId === 'string' ? req.body.listingId : '';
      if (listingId) {
        try {
          listingOwnership[listingId] = await ownsListing(listingId);
        } catch {
          listingOwnership[listingId] = false;
        }
      }
    }
    const validation = validateIngestion({
      requestedBy: subject,
      sourceType: req.body?.sourceType === 'listing_media' ? 'listing_media' : 'document',
      storagePath: req.body?.storagePath,
      mimeType: req.body?.mimeType,
      bytes: req.body?.bytes,
      checksum: req.body?.checksum,
      listingId: req.body?.listingId,
      idempotencyKey: req.body?.idempotencyKey,
    }, { ownsListing: ownershipCheck });
    if (!validation.ok || !validation.value) {
      res.status(400).json({ ok: false, error: 'INGESTION_INVALID', details: validation.errors });
      return;
    }
    try {
      const result = await deps.ingestion.enqueue(validation.value);
      res.status(result.idempotent ? 200 : 202).json({ ok: true, idempotent: result.idempotent, job: result.job });
    } catch {
      fail(res, 503, 'AI_INGESTION_UNAVAILABLE');
    }
  });

  app.get('/api/ai/knowledge/jobs', async (req, res) => {
    const subject = subjectOf(req);
    if (!subject) return fail(res, 401, 'AUTHENTICATION_REQUIRED');
    if (!deps.ingestion) return fail(res, 503, 'AI_INGESTION_UNAVAILABLE');
    try {
      res.json({ ok: true, jobs: await deps.ingestion.listForUser(subject, 20) });
    } catch {
      fail(res, 503, 'AI_INGESTION_UNAVAILABLE');
    }
  });

  app.get('/api/ai/knowledge/jobs/:id', async (req, res) => {
    const subject = subjectOf(req);
    if (!subject) return fail(res, 401, 'AUTHENTICATION_REQUIRED');
    if (!deps.ingestion) return fail(res, 503, 'AI_INGESTION_UNAVAILABLE');
    try {
      const job = await deps.ingestion.get({ id: String(req.params.id), requestedBy: subject });
      if (!job) return fail(res, 404, 'INGESTION_JOB_NOT_FOUND');
      res.json({ ok: true, job });
    } catch {
      fail(res, 503, 'AI_INGESTION_UNAVAILABLE');
    }
  });

  app.get('/api/ai/knowledge/worker/metrics', async (req, res) => {
    const subject = subjectOf(req);
    if (!subject) return fail(res, 401, 'AUTHENTICATION_REQUIRED');
    if (!deps.isAdmin || !(await deps.isAdmin(req))) return fail(res, 403, 'ADMIN_REQUIRED');
    let statuses: Record<string, number> = {};
    if (deps.ingestion) {
      try { statuses = await deps.ingestion.statusSnapshot(); } catch { statuses = {}; }
    }
    res.json({ ok: true, worker: getIngestionWorkerMetrics(), statuses });
  });

  app.post('/api/ai/knowledge/worker/recover', async (req, res) => {
    const subject = subjectOf(req);
    if (!subject) return fail(res, 401, 'AUTHENTICATION_REQUIRED');
    if (!deps.isAdmin || !(await deps.isAdmin(req))) return fail(res, 403, 'ADMIN_REQUIRED');
    if (!deps.ingestion) return fail(res, 503, 'AI_INGESTION_UNAVAILABLE');
    try {
      const recovered = await deps.ingestion.recoverStaleProcessing(Number(req.body?.olderThanMinutes) || 15);
      res.json({ ok: true, recovered });
    } catch {
      fail(res, 503, 'AI_INGESTION_UNAVAILABLE');
    }
  });

  app.post('/api/ai/knowledge/worker/run', async (req, res) => {
    const subject = subjectOf(req);
    if (!subject) return fail(res, 401, 'AUTHENTICATION_REQUIRED');
    if (!deps.isAdmin || !(await deps.isAdmin(req))) return fail(res, 403, 'ADMIN_REQUIRED');
    if (!deps.worker) return fail(res, 503, 'AI_INGESTION_WORKER_UNAVAILABLE');
    try {
      const maxJobs = Math.max(1, Math.min(Number(req.body?.maxJobs) || 10, 25));
      const summary = await deps.worker.runOnce({ maxJobs });
      res.json({ ok: true, summary, worker: getIngestionWorkerMetrics() });
    } catch {
      fail(res, 503, 'AI_INGESTION_WORKER_FAILED');
    }
  });

  app.get('/api/ai/knowledge/config', (req, res) => {
    const subject = subjectOf(req);
    if (!subject) return fail(res, 401, 'AUTHENTICATION_REQUIRED');
    res.json({ ok: true, allowedMimeTypes: ALLOWED_MIME_TYPES, maxBytes: MAX_INGESTION_BYTES });
  });
}
