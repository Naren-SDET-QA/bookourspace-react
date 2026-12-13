import type { ConversationRepository } from './conversationRepository.ts';
import type { EscalationRepository } from './escalationRepository.ts';
import type { KnowledgeIngestionRepository } from './knowledgeIngestion.ts';
import type { IngestionRunSummary, KnowledgeIngestionWorker } from './ingestionWorker.ts';

/**
 * Bounded AI maintenance run used by a scheduler/cron invocation.
 *
 * It only calls operations that already exist and are individually tested:
 * expired escalation transition, conversation retention cleanup, stale-worker
 * recovery, one bounded worker batch and completed-job cleanup. It never opens
 * a server socket and never swaps the migration or schema.
 */

export interface AiMaintenanceDeps {
  conversations: ConversationRepository;
  escalations: EscalationRepository;
  ingestion: KnowledgeIngestionRepository;
  worker: KnowledgeIngestionWorker;
}

export interface AiMaintenanceOptions {
  maxJobs?: number;
  recoveryMinutes?: number;
  conversationRetentionDays?: number;
  completedJobRetentionDays?: number;
}

export interface AiMaintenanceSummary {
  escalatedExpired: number;
  conversationsDeleted: number;
  staleJobsRecovered: number;
  worker: IngestionRunSummary;
  completedJobsDeleted: number;
  durationMs: number;
}

export async function runAiMaintenance(
  deps: AiMaintenanceDeps,
  options: AiMaintenanceOptions = {},
): Promise<AiMaintenanceSummary> {
  const startedAt = Date.now();
  const escalatedExpired = await deps.escalations.expireStale();
  const staleJobsRecovered = await deps.ingestion.recoverStaleProcessing(options.recoveryMinutes ?? 15);
  // Conversations already carry a 30-day expires_at; the retention window keeps
  // the deletion bounded and observable rather than an unbounded table scan.
  const conversationsDeleted = await deps.conversations.cleanupExpired(500);
  const worker = await deps.worker.runOnce({ maxJobs: Math.max(1, Math.min(options.maxJobs ?? 10, 25)) });
  const completedJobsDeleted = await deps.ingestion.cleanupCompleted(options.completedJobRetentionDays ?? 30);
  return {
    escalatedExpired,
    conversationsDeleted,
    staleJobsRecovered,
    worker,
    completedJobsDeleted,
    durationMs: Date.now() - startedAt,
  };
}
