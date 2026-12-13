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
 * It performs only bounded, already-tested operations: expire stale approvals,
 * recover interrupted ingestion jobs, delete expired conversations, process a
 * bounded ingestion batch and clean old completed jobs. No HTTP server, no
 * Redis/BullMQ, no schema change.
 *
 * Safety: refuses to run against hosted Supabase or with NODE_ENV=production
 * unless BOS_AI_MAINTENANCE_CONFIRM=1 is explicitly set.
 */
import { Pool } from 'pg';
import { ConversationRepository } from '../src/server/ai/conversationRepository.ts';
import { EscalationRepository } from '../src/server/ai/escalationRepository.ts';
import { KnowledgeIngestionRepository } from '../src/server/ai/knowledgeIngestion.ts';
import { KnowledgeIngestionWorker, createDefaultIngestionProcessor } from '../src/server/ai/ingestionWorker.ts';
import { createEmbeddingProvider } from '../src/server/ai/embeddingProvider.ts';
import { runAiMaintenance } from '../src/server/ai/aiMaintenance.ts';

function fail(code, detail = {}) {
  process.stdout.write(JSON.stringify({ ok: false, error: code, ...detail }) + '\n');
  process.exit(2);
}

function hostWithoutCredentials(url) {
  try { return new URL(url).hostname; } catch { return 'invalid'; }
}

function assertTargetAllowed(url) {
  const host = hostWithoutCredentials(url);
  const hosted = /(^|\.)supabase\.co$|(^|\.)supabase\.in$|pooler\.supabase|obkfgxjzlscungkhbyvq/i.test(host);
  const confirmed = process.env.BOS_AI_MAINTENANCE_CONFIRM === '1';
  if ((process.env.NODE_ENV === 'production' || hosted) && !confirmed) {
    fail('MAINTENANCE_CONFIRMATION_REQUIRED', { target: hosted ? 'hosted' : 'production', hint: 'set BOS_AI_MAINTENANCE_CONFIRM=1 only for the approved target' });
  }
  return host;
}

async function main() {
  const dbUrl = process.env.BOS_LISTINGS_DATABASE_URL || process.env.DATABASE_URL || process.env.BOS_PG_URL || '';
  if (!dbUrl) fail('DATABASE_URL_REQUIRED');
  const host = assertTargetAllowed(dbUrl);

  const deterministic = process.env.BOS_AI_MAINTENANCE_EMBEDDING === 'deterministic';
  const provider = createEmbeddingProvider(deterministic
    ? { provider: 'deterministic', dimensions: 768 }
    : {
        provider: 'ollama',
        baseUrl: process.env.OLLAMA_BASE_URL || process.env.BOS_OLLAMA_URL,
        model: process.env.OLLAMA_EMBED_MODEL || 'nomic-embed-text',
        dimensions: Number(process.env.OLLAMA_EMBED_DIMENSIONS || 768),
      });

  const pool = new Pool({ connectionString: dbUrl, max: 3, connectionTimeoutMillis: 10_000 });
  const startedAt = Date.now();
  try {
    const ingestion = new KnowledgeIngestionRepository(pool);
    const conversations = new ConversationRepository(pool);
    const escalations = new EscalationRepository(pool);
    const worker = new KnowledgeIngestionWorker({
      repository: ingestion,
      concurrency: Math.max(1, Math.min(Number(process.env.BOS_AI_INGESTION_CONCURRENCY || 2), 8)),
      processor: createDefaultIngestionProcessor(pool, provider),
    });
    const summary = await runAiMaintenance({ conversations, escalations, ingestion, worker }, {
      maxJobs: Number(process.env.BOS_AI_MAINTENANCE_MAX_JOBS || 10),
    });
    process.stdout.write(JSON.stringify({
      ok: true,
      target: host,
      durationMs: Date.now() - startedAt,
      ...summary,
    }) + '\n');
  } catch (error) {
    fail('MAINTENANCE_FAILED', {
      // Stable code only: never leak SQL/provider text or credentials.
      reason: /relation .* does not exist|does not exist/i.test(String(error?.message))
        ? 'AI_TABLES_NOT_MIGRATED'
        : /ECONNREFUSED|ENOTFOUND|timeout/i.test(String(error?.message))
          ? 'DATABASE_UNAVAILABLE'
          : 'MAINTENANCE_ERROR',
    });
  } finally {
    await pool.end().catch(() => {});
  }
}

main().catch(() => fail('MAINTENANCE_ERROR'));
