import type { Pool } from 'pg';
import type { IngestionJob } from './knowledgeIngestion.ts';
import { KnowledgeIngestionRepository } from './knowledgeIngestion.ts';
import { upsertListingEmbedding } from './ragRepository.ts';
import { createDocumentIngestionProcessor } from './documentIngestion.ts';
import type { EmbeddingProvider } from './embeddingProvider.ts';

/**
 * Durable knowledge-ingestion worker.
 *
 * Reuses the repository's atomic `claimNext` (`for update skip locked`), bounded
 * retries/backoff and cleanup. The worker is at-least-once: a crash after
 * processing but before `complete` leaves the job in `processing`, and
 * `recoverStaleProcessing` returns it to the queue. Processors must therefore be
 * idempotent (the default listing-embedding processor is: content hashes skip
 * unchanged rows and upserts are keyed by listing id).
 */

export interface IngestionProcessor {
  process(job: IngestionJob): Promise<void>;
}

export interface IngestionWorkerDeps {
  repository: KnowledgeIngestionRepository;
  processor: IngestionProcessor;
  /** Claim/process concurrency for one run; bounded to keep the pool healthy. */
  concurrency?: number;
  logger?: (event: Record<string, unknown>) => void;
}

export interface IngestionRunSummary {
  recovered: number;
  claimed: number;
  completed: number;
  requeued: number;
  failed: number;
  skipped: number;
  durationMs: number;
  failureCodes: Record<string, number>;
  statuses: Record<string, number>;
}

interface WorkerMetrics {
  runs: number;
  claimed: number;
  completed: number;
  requeued: number;
  failed: number;
  interruptedRecovered: number;
  lastRunAt?: string;
  lastDurationMs: number;
  failureCodes: Record<string, number>;
}

const metrics: WorkerMetrics = {
  runs: 0,
  claimed: 0,
  completed: 0,
  requeued: 0,
  failed: 0,
  interruptedRecovered: 0,
  lastDurationMs: 0,
  failureCodes: {},
};

export function getIngestionWorkerMetrics(): WorkerMetrics {
  return JSON.parse(JSON.stringify(metrics));
}

export function resetIngestionWorkerMetricsForTests(): void {
  Object.assign(metrics, {
    runs: 0, claimed: 0, completed: 0, requeued: 0, failed: 0,
    interruptedRecovered: 0, lastDurationMs: 0, failureCodes: {},
    lastRunAt: undefined,
  });
}

export class KnowledgeIngestionWorker {
  private readonly repository: KnowledgeIngestionRepository;

  private readonly processor: IngestionProcessor;

  private readonly concurrency: number;

  private readonly logger: (event: Record<string, unknown>) => void;

  constructor(deps: IngestionWorkerDeps) {
    this.repository = deps.repository;
    this.processor = deps.processor;
    this.concurrency = Math.max(1, Math.min(deps.concurrency ?? 2, 8));
    this.logger = deps.logger ?? (() => {});
  }

  /**
   * One bounded run. Stops after `maxJobs` or when the queue is empty, so a
   * scheduled/admin invocation can never monopolise the pool or run unbounded.
   */
  async runOnce(options?: { maxJobs?: number; recoverAfterMinutes?: number }): Promise<IngestionRunSummary> {
    const startedAt = Date.now();
    const maxJobs = Math.max(1, Math.min(options?.maxJobs ?? 10, 50));
    const failureCodes: Record<string, number> = {};
    const summary: IngestionRunSummary = {
      recovered: 0, claimed: 0, completed: 0, requeued: 0, failed: 0, skipped: 0,
      durationMs: 0, failureCodes, statuses: {},
    };

    try {
      summary.recovered = await this.repository.recoverStaleProcessing(options?.recoverAfterMinutes ?? 15);
      metrics.interruptedRecovered += summary.recovered;

      while (summary.claimed < maxJobs) {
        const claimCount = Math.min(this.concurrency, maxJobs - summary.claimed);
        const claims = await Promise.all(Array.from({ length: claimCount }, () => this.repository.claimNext()));
        const jobs = claims.filter((job): job is IngestionJob => Boolean(job));
        if (jobs.length === 0) break;
        summary.claimed += jobs.length;

        const results = await Promise.all(jobs.map(async (job) => {
          try {
            await this.processor.process(job);
            await this.repository.complete(job.id);
            return 'completed' as const;
          } catch (error) {
            const code = error instanceof Error && /^[A-Z0-9_]{3,60}$/.test(error.message)
              ? error.message
              : 'INGESTION_PROCESSING_FAILED';
            failureCodes[code] = (failureCodes[code] ?? 0) + 1;
            try {
              const status = await this.repository.fail(job.id, code);
              return status === 'queued' ? 'requeued' as const : 'failed' as const;
            } catch {
              return 'failed' as const;
            }
          }
        }));

        for (const result of results) {
          if (result === 'completed') summary.completed += 1;
          else if (result === 'requeued') summary.requeued += 1;
          else summary.failed += 1;
        }
        this.logger({ event: 'ingestion-batch', claimed: jobs.length, completed: summary.completed, requeued: summary.requeued, failed: summary.failed });
      }
      summary.statuses = await this.repository.statusSnapshot();
      return summary;
    } finally {
      summary.durationMs = Date.now() - startedAt;
      metrics.runs += 1;
      metrics.claimed += summary.claimed;
      metrics.completed += summary.completed;
      metrics.requeued += summary.requeued;
      metrics.failed += summary.failed;
      metrics.lastRunAt = new Date().toISOString();
      metrics.lastDurationMs = summary.durationMs;
      for (const [code, count] of Object.entries(failureCodes)) {
        metrics.failureCodes[code] = (metrics.failureCodes[code] ?? 0) + count;
      }
      if (process.env.NODE_ENV !== 'test') {
        console.info('[ai-ingestion] ' + JSON.stringify({
          runs: metrics.runs, claimed: summary.claimed, completed: summary.completed,
          requeued: summary.requeued, failed: summary.failed, durationMs: summary.durationMs,
        }));
      }
    }
  }
}

export interface DefaultIngestionProcessorOptions {
  /** Reads the referenced Storage object; when absent, documents fail closed. */
  readObject?: (job: IngestionJob) => Promise<Buffer>;
}

/**
 * Default processor: listing media is re-embedded with the existing provider;
 * documents use the approved local extractor when a Storage reader is wired.
 * Without a reader, document jobs fail closed with a stable code.
 */
export function createDefaultIngestionProcessor(
  pool: Pool,
  provider: EmbeddingProvider,
  options: DefaultIngestionProcessorOptions = {},
): IngestionProcessor {
  const documentProcessor = options.readObject
    ? createDocumentIngestionProcessor({ pool, provider, readObject: options.readObject })
    : null;
  return {
    async process(job: IngestionJob): Promise<void> {
      if (job.sourceType === 'document') {
        if (!documentProcessor) throw new Error('DOCUMENT_STORAGE_NOT_CONFIGURED');
        await documentProcessor.process(job);
        return;
      }
      if (job.sourceType !== 'listing_media' || !job.listingId) {
        throw new Error('INGESTION_SOURCE_UNSUPPORTED');
      }
      const result = await pool.query(
        `select id, owner_id, title, category_id, subcategory, entity_type, price, price_unit, status, payload
           from public.listings where id = $1 limit 1`,
        [job.listingId],
      );
      const listing = result.rows[0];
      if (!listing) throw new Error('LISTING_NOT_FOUND');
      if (String(listing.owner_id).toLowerCase() !== String(job.requestedBy).toLowerCase()) {
        throw new Error('LISTING_NOT_OWNED');
      }
      if (listing.status !== 'active') throw new Error('LISTING_NOT_PUBLISHED');
      const payload = listing.payload && typeof listing.payload === 'object' ? listing.payload : {};
      await upsertListingEmbedding(pool, provider, {
        id: String(listing.id),
        title: String(listing.title || ''),
        sectionType: String(listing.entity_type || ''),
        categoryId: String(listing.category_id || ''),
        subcategory: String(listing.subcategory || ''),
        city: String(payload.city || ''),
        area: String(payload.area || payload.locality || ''),
        price: Number(listing.price || 0),
        priceUnit: String(listing.price_unit || ''),
        description: typeof payload.description === 'string' ? payload.description : '',
        titleTe: typeof payload.titleTe === 'string' ? payload.titleTe : '',
        descriptionTe: typeof payload.descriptionTe === 'string' ? payload.descriptionTe : '',
        amenities: Array.isArray(payload.amenities) ? payload.amenities.map(String) : [],
        capacity: Number(payload.capacity || 0) || undefined,
        published: true,
        sourceRef: `listing:${listing.id}`,
      });
    },
  };
}
