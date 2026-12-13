import crypto from 'node:crypto';
import path from 'node:path';
import type { Pool } from 'pg';
import type { EmbeddingProvider } from './embeddingProvider.ts';
import type { IngestionJob } from './knowledgeIngestion.ts';
import type { IngestionProcessor } from './ingestionWorker.ts';
import { DocumentExtractionError, chunkDocumentText, extractDocument } from './documentExtractor.ts';

/**
 * Document ingestion processor.
 *
 * Bytes are read from Supabase Storage through an injected reader (never from a
 * database column and never from the request body), verified against the
 * recorded size/checksum, extracted with the approved local extractor, chunked,
 * embedded with the existing 768-d provider, then written transactionally and
 * idempotently (one document row per job id, chunks replaced atomically).
 */

export interface DocumentIngestionDeps {
  pool: Pool;
  provider: EmbeddingProvider;
  readObject: (job: IngestionJob) => Promise<Buffer>;
  maxChunks?: number;
}

const DOCUMENT_PREFIX = 'knowledge/';

function sha256(bytes: Buffer): string {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

export function createDocumentIngestionProcessor(deps: DocumentIngestionDeps): IngestionProcessor {
  const maxChunks = Math.max(1, Math.min(deps.maxChunks ?? 200, 400));
  return {
    async process(job: IngestionJob): Promise<void> {
      if (job.sourceType !== 'document') throw new Error('DOCUMENT_JOB_REQUIRED');
      if (!job.storagePath.startsWith(`${DOCUMENT_PREFIX}${job.requestedBy}/`) || job.storagePath.includes('..')) {
        throw new Error('DOCUMENT_PATH_FORBIDDEN');
      }
      let bytes: Buffer;
      try {
        bytes = await deps.readObject(job);
      } catch (error) {
        const message = error instanceof Error ? error.message : '';
        throw new Error(/^[A-Z0-9_]{3,60}$/.test(message) ? message : 'DOCUMENT_READ_FAILED');
      }
      if (!Buffer.isBuffer(bytes) || bytes.length === 0) throw new Error('DOCUMENT_EMPTY');
      if (bytes.length !== Number(job.bytes)) throw new Error('DOCUMENT_SIZE_MISMATCH');
      if (sha256(bytes) !== String(job.checksum).toLowerCase()) throw new Error('DOCUMENT_CHECKSUM_MISMATCH');

      let extracted;
      try {
        extracted = extractDocument({
          bytes,
          mimeType: job.mimeType,
          title: path.basename(job.storagePath),
        });
      } catch (error) {
        if (error instanceof DocumentExtractionError) throw error;
        throw new Error('DOCUMENT_EXTRACTION_FAILED');
      }

      const chunks = chunkDocumentText(extracted.text, maxChunks);
      if (chunks.length === 0) throw new Error('DOCUMENT_EMPTY');
      let vectors: number[][];
      try {
        vectors = await deps.provider.embed(chunks);
      } catch {
        throw new Error('DOCUMENT_EMBEDDING_FAILED');
      }
      if (!Array.isArray(vectors) || vectors.length !== chunks.length
          || vectors.some((vector) => !Array.isArray(vector) || vector.length !== 768
            || vector.some((value) => typeof value !== 'number' || !Number.isFinite(value)))) {
        throw new Error('DOCUMENT_EMBEDDING_INVALID');
      }

      const client = await deps.pool.connect();
      try {
        await client.query('begin');
        const documentId = crypto.randomUUID();
        const document = await client.query(
          `insert into public.ai_knowledge_documents
             (id, job_id, owner_id, title, source_path, mime_type, content_sha256, chunk_count, total_chars)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
           on conflict (job_id) do update
             set title = excluded.title,
                 source_path = excluded.source_path,
                 mime_type = excluded.mime_type,
                 content_sha256 = excluded.content_sha256,
                 chunk_count = excluded.chunk_count,
                 total_chars = excluded.total_chars,
                 updated_at = now()
           returning id`,
          [documentId, job.id, job.requestedBy, extracted.title, job.storagePath, job.mimeType,
            sha256(bytes), chunks.length, extracted.text.length],
        );
        const id = String(document.rows[0].id);
        await client.query('delete from public.ai_knowledge_document_chunks where document_id = $1', [id]);
        for (let index = 0; index < chunks.length; index += 1) {
          await client.query(
            `insert into public.ai_knowledge_document_chunks (document_id, chunk_index, content, content_tsv, embedding)
             values ($1,$2,$3,to_tsvector('simple',$3),$4::vector)`,
            [id, index, chunks[index], JSON.stringify(vectors[index])],
          );
        }
        await client.query('commit');
      } catch (error) {
        await client.query('rollback').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    },
  };
}
