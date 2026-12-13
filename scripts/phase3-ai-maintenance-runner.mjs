#!/usr/bin/env node
/**
 * Scheduled AI maintenance entrypoint.
 *
 * Intended invocation (owner-configured cron / admin console / platform
 * scheduler), every 1-5 minutes:
 *
 *   BOS_AI_MAINTENANCE_CONFIRM=1 \
 *   BOS_LISTINGS_DATABASE_URL='postgres://...' \
 *   npx tsx scripts/phase3-ai-maintenance-runner.mjs
 *
 * Operationally hardened:
 *  - PostgreSQL session advisory lock prevents overlapping runs (cron overlap,
 *    slow run, or multiple replicas); released automatically on connection close.
 *  - Bounded retries with backoff for transient database failures.
 *  - Machine-readable JSON result; exit codes: 0 ok/skipped, 2 run failure,
 *    3 completed with terminal job failures (alert).
 *  - Refuses hosted Supabase/production targets unless explicitly confirmed.
 *
 * It performs only bounded, already-tested operations: expire stale approvals,
 * recover interrupted ingestion jobs, delete expired conversations, process a
 * bounded ingestion batch and clean old completed jobs. No HTTP server, no
 * Redis/BullMQ, no schema change.
 */
import { Pool } from 'pg';
import { ConversationRepository } from '../src/server/ai/conversationRepository.ts';
import { EscalationRepository } from '../src/server/ai/escalationRepository.ts';
import { KnowledgeIngestionRepository } from '../src/server/ai/knowledgeIngestion.ts';
import { KnowledgeIngestionWorker, createDefaultIngestionProcessor } from '../src/server/ai/ingestionWorker.ts';
import { createEmbeddingProvider } from '../src/server/ai/embeddingProvider.ts';
import { runAiMaintenance } from '../src/server/ai/aiMaintenance.ts';
import {
  MAINTENANCE_LOCK_NAME,
  isTransientDbError,
  releaseMaintenanceLock,
  tryAcquireMaintenanceLock,
  withRetries,
} from '../src/server/ai/maintenanceRuntime.ts';

function emit(payload) {
  process.stdout.write(JSON.stringify(payload) + '\n');
}

function fail(code, detail = {}, exitCode = 2) {
  emit({ ok: false, error: code, ...detail });
  process.exit(exitCode);
}

function hostWithoutCredentials(url) {
  try { return new URL(url).hostname; } catch { return 'invalid'; }
}

function assertTargetAllowed(url) {
  const host = hostWithoutCredentials(url);
  const hosted = /(^|\.)supabase\.co$|(^|\.)supabase\.in$|pooler\.supabase|obkfgxjzlscungkhbyvq/i.test(host);
  const confirmed = process.env.BOS_AI_MAINTENANCE_CONFIRM === '1';
  if ((process.env.NODE_ENV === 'production' || hosted) && !confirmed) {
    fail('MAINTENANCE_CONFIRMATION_REQUIRED', {
      target: hosted ? 'hosted' : 'production',
      hint: 'set BOS_AI_MAINTENANCE_CONFIRM=1 only for the approved target',
    });
  }
  return { host, confirmed };
}

function stableFailureCode(error) {
  const message = String(error?.message || '');
  if (/relation .* does not exist|does not exist/i.test(message)) return 'AI_TABLES_NOT_MIGRATED';
  if (/ECONNREFUSED|ENOTFOUND|timeout|too many clients/i.test(message)) return 'DATABASE_UNAVAILABLE';
  return 'MAINTENANCE_ERROR';
}

async function main() {
  const dbUrl = process.env.BOS_LISTINGS_DATABASE_URL || process.env.DATABASE_URL || process.env.BOS_PG_URL || '';
  if (!dbUrl) fail('DATABASE_URL_REQUIRED');
  const target = assertTargetAllowed(dbUrl);

  const deterministic = process.env.BOS_AI_MAINTENANCE_EMBEDDING === 'deterministic';
  const provider = createEmbeddingProvider(deterministic
    ? { provider: 'deterministic', dimensions: 768 }
    : {
        provider: 'ollama',
        baseUrl: process.env.OLLAMA_BASE_URL || process.env.BOS_OLLAMA_URL,
        model: process.env.OLLAMA_EMBED_MODEL || 'nomic-embed-text',
        dimensions: Number(process.env.OLLAMA_EMBED_DIMENSIONS || 768),
      });

  const pool = new Pool({ connectionString: dbUrl, max: 4, connectionTimeoutMillis: 10_000 });
  const lockClient = await pool.connect().catch((error) => fail(stableFailureCode(error)));
  const startedAt = Date.now();
  let lockHeld = false;
  try {
    lockHeld = await tryAcquireMaintenanceLock(lockClient).catch((error) => fail(stableFailureCode(error)));
    if (!lockHeld) {
      emit({
        ok: true,
        status: 'skipped',
        reason: 'LOCK_HELD',
        lock: MAINTENANCE_LOCK_NAME,
        target: target.host,
        durationMs: Date.now() - startedAt,
      });
      return;
    }

    const ingestion = new KnowledgeIngestionRepository(pool);
    const conversations = new ConversationRepository(pool);
    const escalations = new EscalationRepository(pool);
    const worker = new KnowledgeIngestionWorker({
      repository: ingestion,
      concurrency: Math.max(1, Math.min(Number(process.env.BOS_AI_INGESTION_CONCURRENCY || 2), 8)),
      processor: createDefaultIngestionProcessor(pool, provider),
    });

    const { result: summary, attempts } = await withRetries(
      () => runAiMaintenance({ conversations, escalations, ingestion, worker }, {
        maxJobs: Number(process.env.BOS_AI_MAINTENANCE_MAX_JOBS || 10),
      }),
      {
        attempts: Number(process.env.BOS_AI_MAINTENANCE_ATTEMPTS || 3),
        baseDelayMs: Number(process.env.BOS_AI_MAINTENANCE_RETRY_BASE_MS || 1500),
      },
    );

    const terminalFailures = Number(summary.worker?.failed || 0);
    emit({
      ok: true,
      status: terminalFailures > 0 ? 'completed_with_failures' : 'completed',
      lock: MAINTENANCE_LOCK_NAME,
      target: target.host,
      attempts,
      durationMs: Date.now() - startedAt,
      ...summary,
    });
    if (terminalFailures > 0) process.exitCode = 3;
  } catch (error) {
    fail(stableFailureCode(error), {
      target: target.host,
      transient: isTransientDbError(error),
      durationMs: Date.now() - startedAt,
    });
  } finally {
    if (lockHeld) await releaseMaintenanceLock(lockClient).catch(() => {});
    lockClient.release();
    await pool.end().catch(() => {});
  }
}

main().catch((error) => fail(stableFailureCode(error)));
