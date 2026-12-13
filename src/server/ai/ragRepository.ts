import type { Pool } from 'pg';
import type { RagListing } from './multiAgentRag.ts';
import type { EmbeddingProvider } from './embeddingProvider.ts';
import { embeddingContentHash } from './embeddingProvider.ts';

export interface RagSearchOptions {
  queryText: string;
  queryEmbedding: number[];
  matchThreshold?: number;
  matchCount?: number;
  sectionType?: string;
  city?: string;
}

export async function searchPublishedRagListings(pool: Pool, options: RagSearchOptions): Promise<RagListing[]> {
  const result = await pool.query(
    `select listing_id, title, category_id, subcategory, section_type, city, area,
            price, price_unit, payload, relevance_score, source_ref
       from public.search_ai_listing_embeddings($1::vector, $2, $3, $4, $5, $6)`,
    [JSON.stringify(options.queryEmbedding), options.queryText, options.matchThreshold ?? 0.72, Math.min(options.matchCount ?? 20, 50), options.sectionType ?? null, options.city ?? null],
  );
  return result.rows.map((row) => ({
    id: String(row.listing_id), title: String(row.title), categoryId: String(row.category_id || ''), subcategory: String(row.subcategory || ''), sectionType: String(row.section_type || ''), city: String(row.city || ''), area: String(row.area || ''), price: Number(row.price || 0), priceUnit: String(row.price_unit || ''), published: true, tags: [], highlights: [], amenities: Array.isArray(row.payload?.amenities) ? row.payload.amenities.map(String) : [], capacity: Number(row.payload?.capacity || row.payload?.seatingCapacity || 0) || undefined, description: typeof row.payload?.description === 'string' ? row.payload.description : '', titleTe: typeof row.payload?.titleTe === 'string' ? row.payload.titleTe : '', descriptionTe: typeof row.payload?.descriptionTe === 'string' ? row.payload.descriptionTe : '', sourceRef: String(row.source_ref), relevanceScore: Number(row.relevance_score || 0),
  }));
}

export async function upsertListingEmbedding(pool: Pool, provider: EmbeddingProvider, listing: RagListing): Promise<'upserted' | 'unchanged'> {
  const content = [listing.title, listing.titleTe, listing.sectionType, listing.categoryId, listing.subcategory, listing.city, listing.area, listing.description, listing.descriptionTe, ...(listing.tags ?? []), ...(listing.highlights ?? [])].filter(Boolean).join('\n');
  const contentHash = embeddingContentHash(content);
  const existing = await pool.query('select content_hash, embedding_model from public.ai_listing_embeddings where listing_id = $1', [listing.id]);
  if (existing.rows[0]?.content_hash === contentHash && existing.rows[0]?.embedding_model === provider.model) return 'unchanged';
  const [embedding] = await provider.embed([content]);
  await pool.query(
    `insert into public.ai_listing_embeddings (listing_id, content_hash, embedding_model, embedding_dimensions, embedding, content_tsv, indexed_at, updated_at)
     values ($1, $2, $3, $4, $5::vector, to_tsvector('simple', $6), now(), now())
     on conflict (listing_id) do update set content_hash = excluded.content_hash, embedding_model = excluded.embedding_model, embedding_dimensions = excluded.embedding_dimensions, embedding = excluded.embedding, content_tsv = excluded.content_tsv, indexed_at = excluded.indexed_at, updated_at = excluded.updated_at`,
    [listing.id, contentHash, provider.model, provider.dimensions, JSON.stringify(embedding), content],
  );
  return 'upserted';
}
