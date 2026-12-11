import crypto from 'node:crypto';

export type AgentName =
  | 'orchestrator'
  | 'search'
  | 'location'
  | 'pricing'
  | 'recommendation'
  | 'availability'
  | 'listing_information'
  | 'security';

export interface RagListing {
  id: string;
  title: string;
  sectionType: string;
  categoryId?: string;
  subcategory?: string;
  city?: string;
  area?: string;
  price?: number;
  priceUnit?: string;
  rating?: number;
  reviewCount?: number;
  verified?: boolean;
  published?: boolean;
  available?: boolean;
  distanceKm?: number;
  capacity?: number;
  amenities?: string[];
  tags?: string[];
  highlights?: string[];
  description?: string;
  sourceRef?: string;
  relevanceScore?: number;
}

export interface AgentTrace {
  agent: AgentName;
  status: 'ok' | 'skipped' | 'error';
  startedAt: string;
  durationMs: number;
  attempts: number;
  detail?: string;
}

export interface AgentState {
  requestId: string;
  query: string;
  language: 'en' | 'te';
  filters: Record<string, unknown>;
  candidates: RagListing[];
  eligible: RagListing[];
  selected: RagListing[];
  reasons: Record<string, string[]>;
  sources: Array<{ listingId: string; sourceRef: string; title: string }>;
  answer: string;
  traces: AgentTrace[];
  warnings: string[];
  tokenUsage?: { input: number; output: number; estimatedCostUsd: number };
}

export interface MultiAgentSearchRequest {
  query: string;
  language?: 'en' | 'te';
  filters?: Record<string, unknown>;
  candidates: RagListing[];
  maxResults?: number;
  authorizeListing?: (listing: RagListing) => boolean | Promise<boolean>;
}

export interface MultiAgentSearchResponse {
  ok: true;
  requestId: string;
  answer: string;
  recommendations: Array<{
    listingId: string;
    title: string;
    score: number;
    whyItMatches: string[];
    sourceRef: string;
  }>;
  comparison: Array<{ listingId: string; title: string; price?: number; rating?: number; capacity?: number; amenities: string[]; availability?: boolean }>;
  clarifyingQuestions: string[];
  sources: AgentState['sources'];
  trace: AgentTrace[];
  warnings: string[];
  tokenUsage?: AgentState['tokenUsage'];
}

const MAX_QUERY_LENGTH = 800;
const MAX_CANDIDATES = 50;
const MAX_RETRIES = 1;

function now() { return new Date().toISOString(); }

function safeText(value: unknown, max: number): string {
  return String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}

function trace<T>(state: AgentState, agent: AgentName, work: () => Promise<T> | T): Promise<T> {
  const started = Date.now();
  const entry: AgentTrace = { agent, status: 'ok', startedAt: now(), durationMs: 0, attempts: 0 };
  state.traces.push(entry);
  return (async () => {
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      entry.attempts = attempt + 1;
      try {
        const result = await Promise.race([
          Promise.resolve(work()),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error('AGENT_TIMEOUT')), 1500)),
        ]);
        entry.durationMs = Date.now() - started;
        return result;
      } catch (error) {
        if (attempt === MAX_RETRIES) {
          entry.status = 'error';
          entry.detail = error instanceof Error ? error.message : 'AGENT_ERROR';
          entry.durationMs = Date.now() - started;
          throw error;
        }
      }
    }
    throw new Error('AGENT_RETRY_EXHAUSTED');
  })();
}

function searchable(listing: RagListing): string {
  return [listing.title, listing.sectionType, listing.categoryId, listing.subcategory, listing.city, listing.area, listing.description, ...(listing.tags ?? []), ...(listing.highlights ?? [])]
    .filter(Boolean).join(' ').toLowerCase();
}

function queryWords(query: string): string[] {
  return query.toLowerCase().split(/[^a-z0-9\u0c00-\u0c7f]+/i).filter((word) => word.length >= 3 && !['the', 'and', 'for', 'with', 'near', 'best'].includes(word)).slice(0, 24);
}

function maxBudget(filters: Record<string, unknown>, query: string): number | null {
  const fromFilter = Number(filters.maxBudget);
  if (Number.isFinite(fromFilter) && fromFilter > 0) return fromFilter;
  const match = query.match(/(?:under|below|max|budget|₹|rs\.?)[^\d]*(\d[\d,]*)/i);
  return match ? Number(match[1].replace(/,/g, '')) : null;
}

function requiredAmenities(filters: Record<string, unknown>): string[] {
  const value = filters.mandatoryAmenities ?? filters.amenities;
  return Array.isArray(value) ? value.map((item) => safeText(item, 60).toLowerCase()).filter(Boolean).slice(0, 12) : [];
}

function requestedCapacity(filters: Record<string, unknown>, query: string): number | null {
  const explicit = Number(filters.capacity ?? filters.minCapacity);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  const match = query.match(/(\d[\d,]*)\s*(?:people|guests|persons|pax|capacity|seats)/i);
  return match ? Number(match[1].replace(/,/g, '')) : null;
}

export async function runMultiAgentSearch(input: MultiAgentSearchRequest): Promise<MultiAgentSearchResponse> {
  const requestId = crypto.randomUUID();
  const query = safeText(input.query, MAX_QUERY_LENGTH);
  const language = input.language === 'te' ? 'te' : 'en';
  const filters = input.filters ?? {};
  const state: AgentState = {
    requestId, query, language, filters, candidates: [], eligible: [], selected: [], reasons: {}, sources: [], answer: '', traces: [], warnings: [],
  };

  await trace(state, 'orchestrator', () => {
    if (!query) throw new Error('QUERY_REQUIRED');
    state.candidates = (Array.isArray(input.candidates) ? input.candidates : []).slice(0, MAX_CANDIDATES).map((item) => ({
      ...item,
      id: safeText(item.id, 160),
      title: safeText(item.title, 200),
      description: safeText(item.description, 1200),
      tags: (item.tags ?? []).slice(0, 10).map((tag) => safeText(tag, 80)),
      highlights: (item.highlights ?? []).slice(0, 10).map((value) => safeText(value, 120)),
    }));
  });

  await trace(state, 'security', async () => {
    const authorized = input.authorizeListing
      ? await Promise.all(state.candidates.map(async (item) => [item, await input.authorizeListing!(item)] as const))
      : state.candidates.map((item) => [item, true] as const);
    state.candidates = authorized.filter(([, allowed]) => allowed).map(([item]) => item).filter((item) => item.published !== false);
    if (!state.candidates.length) state.warnings.push('No authorized published listings were available.');
  });

  const branchResults = await Promise.all([
    trace(state, 'location', () => {
      const city = safeText(filters.city, 80).toLowerCase();
      const area = safeText(filters.area, 100).toLowerCase();
      return !city && !area ? state.candidates : state.candidates.filter((item) => (!city || searchable(item).includes(city)) && (!area || searchable(item).includes(area)));
    }),
    trace(state, 'pricing', () => {
      const budget = maxBudget(filters, query);
      return !budget ? state.candidates : state.candidates.filter((item) => !item.price || item.price <= budget);
    }),
    trace(state, 'availability', () => {
      return filters.availableOnly === true ? state.candidates.filter((item) => item.available !== false) : state.candidates;
    }),
    trace(state, 'search', () => {
      const words = queryWords(query);
      return state.candidates.filter((item) => words.length === 0 || words.some((word) => searchable(item).includes(word)));
    }),
  ]);

  const capacity = requestedCapacity(filters, query);
  const amenities = requiredAmenities(filters);
  state.candidates = state.candidates.filter((item) => {
    if (!branchResults.every((branch) => branch.some((candidate) => candidate.id === item.id))) return false;
    if (capacity && (item.capacity == null || item.capacity < capacity)) return false;
    const availableAmenities = (item.amenities ?? []).map((value) => value.toLowerCase());
    return !amenities.some((required) => !availableAmenities.some((available) => available.includes(required)));
  });

  state.eligible = state.candidates;
  await trace(state, 'recommendation', () => {
    const words = queryWords(query);
    const scored = state.eligible.map((item) => {
      const text = searchable(item);
      const hits = words.filter((word) => text.includes(word)).length;
      const score = Math.min(99, Math.max(50, 60 + hits * 7 + (item.verified ? 8 : 0) + Math.min(10, Math.round((item.rating ?? 0) * 2))));
      const reasons = [`${hits} direct query match${hits === 1 ? '' : 'es'}`];
      if (item.verified) reasons.push('Verified listing');
      if (item.rating) reasons.push(`${item.rating.toFixed(1)} rating`);
      if (capacity && item.capacity != null) reasons.push(`Capacity for ${item.capacity.toLocaleString('en-IN')}`);
      if (amenities.length) reasons.push(`Matches ${amenities.join(', ')}`);
      state.reasons[item.id] = reasons;
      return { item, score };
    });
    scored.sort((a, b) => b.score - a.score || (b.item.rating ?? 0) - (a.item.rating ?? 0));
    state.selected = scored.slice(0, Math.max(1, Math.min(input.maxResults ?? 3, 5))).map(({ item }) => item);
  });

  await trace(state, 'listing_information', () => {
    state.sources = state.selected.map((item) => ({ listingId: item.id, title: item.title, sourceRef: item.sourceRef || `listing:${item.id}` }));
    const first = state.selected[0];
    state.answer = first
      ? language === 'te' ? `మీ అభ్యర్థనకు సరిపోయే ${state.selected.length} ఎంపికలను కనుగొన్నాను. మొదటి ఎంపిక: ${first.title}.` : `I found ${state.selected.length} grounded option${state.selected.length === 1 ? '' : 's'} for your request. Top match: ${first.title}.`
      : language === 'te' ? 'మీ అభ్యర్థనకు సరిపోయే ప్రచురిత ఎంపికలు కనబడలేదు.' : 'I could not find an authorized published listing matching those filters.';
  });

  const recommendations = state.selected.map((item) => ({
    listingId: item.id, title: item.title, score: Math.min(99, Math.max(50, 60 + (state.reasons[item.id]?.length ?? 0) * 7)), whyItMatches: state.reasons[item.id] ?? [], sourceRef: item.sourceRef || `listing:${item.id}`,
  }));
  const clarifyingQuestions = state.selected.length === 0 && (!maxBudget(filters, query) || !capacity)
    ? [language === 'te' ? 'మీ బడ్జెట్ మరియు అవసరమైన సామర్థ్యాన్ని చెప్పగలరా?' : 'What budget and minimum capacity should I use?']
    : [];
  const comparison = state.selected.map((item) => ({ listingId: item.id, title: item.title, price: item.price, rating: item.rating, capacity: item.capacity, amenities: item.amenities ?? [], availability: item.available }));
  return { ok: true, requestId, answer: state.answer, recommendations, comparison, clarifyingQuestions, sources: state.sources, trace: state.traces, warnings: state.warnings, tokenUsage: state.tokenUsage };
}
