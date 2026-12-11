import type express from 'express';
import type { Pool } from 'pg';
import { createEmbeddingProvider, type EmbeddingProvider } from './embeddingProvider';
import { searchPublishedRagListings } from './ragRepository';
import { runMultiAgentSearch } from './multiAgentRag';
import { updateConversation } from './conversationState';
import { createOllamaLlm } from './localOllama';

export interface MultiAgentSearchApiDeps {
  pool?: Pool;
  provider?: EmbeddingProvider;
  env?: NodeJS.ProcessEnv;
  resolveSubject?: (req: express.Request) => string | null;
}

export function registerMultiAgentSearchApi(app: express.Express, deps: MultiAgentSearchApiDeps): void {
  app.post('/api/ai/multi-agent-search', async (req, res) => {
    if (!deps.pool) {
      res.status(503).json({ ok: false, error: 'DATABASE_REQUIRED_FOR_RAG' });
      return;
    }
    const query = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 800) : '';
    if (!query) {
      res.status(400).json({ ok: false, error: 'QUERY_REQUIRED' });
      return;
    }
    try {
      const env = deps.env ?? process.env;
      if (env.BOS_ENABLE_LIVE_RAG !== '1') {
        res.status(503).json({ ok: false, error: 'LIVE_RAG_DISABLED', message: 'Live vector retrieval is disabled until pgvector verification is complete.' });
        return;
      }
      const requestedFilters = (req.body?.filters && typeof req.body.filters === 'object') ? req.body.filters : {};
      const subject = deps.resolveSubject?.(req) ?? null;
      if (!subject) {
        res.status(401).json({ ok: false, error: 'AUTHENTICATION_REQUIRED' });
        return;
      }
      const conversation = subject
        ? updateConversation({ id: typeof req.body?.conversationId === 'string' ? req.body.conversationId : undefined, subject, query, language: req.body?.language === 'te' ? 'te' : 'en', filters: requestedFilters })
        : null;
      const filters = conversation?.filters ?? requestedFilters;
      const provider = deps.provider ?? createEmbeddingProvider({
        provider: 'ollama', baseUrl: env.OLLAMA_BASE_URL || env.BOS_OLLAMA_URL,
        model: env.OLLAMA_EMBED_MODEL || env.BOS_OLLAMA_EMBED_MODEL || 'nomic-embed-text', dimensions: Number(env.OLLAMA_EMBED_DIMENSIONS || 768),
      });
      const llm = createOllamaLlm({ baseUrl: env.OLLAMA_BASE_URL || env.BOS_OLLAMA_URL, model: env.OLLAMA_LLM_MODEL || env.BOS_OLLAMA_LLM_MODEL || 'qwen2.5:3b' });
      await llm.checkAvailable();
      const matchThreshold = Number(req.body?.matchThreshold);
      const maxResults = Number(req.body?.maxResults);
      const safeMatchThreshold = Number.isFinite(matchThreshold) ? Math.min(Math.max(matchThreshold, 0), 1) : 0.72;
      const safeMaxResults = Number.isFinite(maxResults) ? Math.min(Math.max(Math.trunc(maxResults), 1), 20) : 20;
      const [queryEmbedding] = await provider.embed([query]);
      const candidates = await searchPublishedRagListings(deps.pool, {
        queryText: query,
        queryEmbedding,
        matchThreshold: safeMatchThreshold,
        matchCount: safeMaxResults,
        sectionType: typeof filters.sectionType === 'string' ? filters.sectionType : undefined,
        city: typeof filters.city === 'string' ? filters.city : undefined,
      });
      const result = await runMultiAgentSearch({ query, language: req.body?.language === 'te' ? 'te' : 'en', filters, candidates, maxResults: Math.min(safeMaxResults, 3) });
      const grounded = await llm.generate(`Answer only from these retrieved sources. If insufficient, say so. Query: ${query}\nSources:\n${result.sources.map((source) => `${source.sourceRef}: ${source.title}`).join('\n')}`, 'You are a grounded marketplace assistant. Never invent price, availability, amenities, or booking confirmation.');
      res.json({ ...result, answer: grounded, conversationId: conversation?.id, conversationTurn: conversation?.turns, retrieval: { provider: provider.model, dimensions: provider.dimensions, candidateCount: candidates.length }, localAi: true });
    } catch (error) {
      res.status(503).json({ ok: false, error: error instanceof Error ? error.message : 'RAG_UNAVAILABLE' });
    }
  });
}
