import crypto from 'node:crypto';
import { classifyIntent, intentNeedsListingRetrieval, validatePlan, type Intent, type SupervisorPlan } from './supervisor.ts';
import { planNotificationChannels, type NotificationPolicy, type NotificationPlan } from '../notificationService';

/**
 * Booking communications may use RAG for context, but channel authorization
 * remains deterministic and outside the model. This adapter is intentionally
 * small so future booking-event retrieval can feed context without granting
 * the agent delivery authority.
 */
export function planAgentBookingNotification(policy: NotificationPolicy): NotificationPlan {
  return planNotificationChannels(policy);
}

export type AgentName =
  | 'orchestrator'
  | 'security'
  | 'search'
  | 'location'
  | 'pricing'
  | 'recommendation'
  | 'availability'
  | 'booking'
  | 'policy'
  | 'support'
  | 'listing_information';

export interface RagListing {
  id: string;
  title: string;
  titleTe?: string;
  descriptionTe?: string;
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
  intent: Intent;
  plan: SupervisorPlan;
  filters: Record<string, unknown>;
  candidates: RagListing[];
  eligible: RagListing[];
  selected: RagListing[];
  reasons: Record<string, string[]>;
  sources: Array<{ listingId: string; sourceRef: string; title: string }>;
  answer: string;
  traces: AgentTrace[];
  warnings: string[];
  insufficientEvidence: boolean;
  escalationRecommended: boolean;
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
  intent: Intent;
  specialists: AgentName[];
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
  insufficientEvidence: boolean;
  escalationRecommended: boolean;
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
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error('AGENT_TIMEOUT')), state.plan.budgets.timeoutMs)),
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
  return [listing.title, listing.titleTe, listing.sectionType, listing.categoryId, listing.subcategory, listing.city, listing.area, listing.description, listing.descriptionTe, ...(listing.tags ?? []), ...(listing.highlights ?? [])]
    .filter(Boolean).join(' ').toLowerCase();
}

function queryWords(query: string): string[] {
  return query.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word.length >= 3 && !['the', 'and', 'for', 'with', 'near', 'best'].includes(word)).slice(0, 24);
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

/** Hard constraints are deterministic filters, not agents, and always apply. */
function applyHardFilters(listing: RagListing, filters: Record<string, unknown>, query: string): boolean {
  const city = safeText(filters.city, 80).toLowerCase();
  const area = safeText(filters.area, 100).toLowerCase();
  const section = safeText(filters.sectionType, 60).toLowerCase();
  const text = searchable(listing);
  if (city && !text.includes(city)) return false;
  if (area && !text.includes(area)) return false;
  if (section && !text.includes(section)) return false;
  const budget = maxBudget(filters, query);
  if (budget && listing.price && listing.price > budget) return false;
  const capacity = requestedCapacity(filters, query);
  if (capacity && (listing.capacity == null || listing.capacity < capacity)) return false;
  const amenities = requiredAmenities(filters);
  const available = (listing.amenities ?? []).map((value) => value.toLowerCase());
  if (amenities.some((required) => !available.some((item) => item.includes(required)))) return false;
  if (filters.availableOnly === true && listing.available === false) return false;
  return true;
}

const POLICY_TOPICS: Array<{ topic: string; sourceRef: string; patterns: RegExp[]; en: string; te: string }> = [
  {
    topic: 'refunds',
    sourceRef: 'policy:refund-policy',
    patterns: [/refund|రీఫండ్/i],
    en: 'Refunds follow the published cancellation policy and are processed by the payment service after an authorised review. BookOurSpace support cannot approve a refund in chat; a refund request is recorded and reviewed by a human.',
    te: 'రీఫండ్‌లు ప్రచురిత రద్దు విధానం ప్రకారం, అధికారిక సమీక్ష తర్వాత చెల్లింపు సేవ ద్వారా నిర్వహించబడతాయి. చాట్‌లో రీఫండ్ ఆమోదించబడదు; అభ్యర్థన నమోదు చేయబడి మనిషి సమీక్షిస్తారు.',
  },
  {
    topic: 'cancellation',
    sourceRef: 'policy:refund-policy',
    patterns: [/cancell?ation|cancel|రద్దు/i],
    en: 'Cancellation terms depend on the booking type and the time before the start. You can cancel from My Bookings where the applicable policy and any refund quote are shown before you confirm.',
    te: 'రద్దు నిబంధనలు బుకింగ్ రకం మరియు ప్రారంభానికి ముందు ఉన్న సమయంపై ఆధారపడి ఉంటాయి. My Bookings నుండి రద్దు చేయవచ్చు; నిర్ధారణకు ముందు వర్తించే విధానం మరియు రీఫండ్ వివరాలు చూపబడతాయి.',
  },
  {
    topic: 'payments',
    sourceRef: 'policy:terms',
    patterns: [/payment|pay|upi|razorpay|చెల్లింపు/i],
    en: 'Payments are verified by the server through the configured payment provider. A booking is confirmed only after the server verifies settlement; chat cannot confirm or alter a payment.',
    te: 'చెల్లింపులు సర్వర్ ద్వారా కాన్ఫిగర్ చేసిన చెల్లింపు ప్రొవైడర్‌తో ధృవీకరించబడతాయి. సర్వర్ ధృవీకరించిన తర్వాతే బుకింగ్ నిర్ధారించబడుతుంది; చాట్ చెల్లింపును నిర్ధారించలేదు లేదా మార్చలేదు.',
  },
  {
    topic: 'privacy',
    sourceRef: 'policy:privacy',
    patterns: [/privacy|data|personal information|గోప్యత|డేటా/i],
    en: 'Personal data is used only to provide the requested service and is retained per the privacy policy. You can request account closure from Profile → Delete Account.',
    te: 'వ్యక్తిగత డేటా అభ్యర్థించిన సేవ కోసమే ఉపయోగించబడుతుంది మరియు గోప్యతా విధానం ప్రకారం నిల్వ చేయబడుతుంది. Profile → Delete Account నుండి ఖాతా మూసివేతను అభ్యర్థించవచ్చు.',
  },
  {
    topic: 'terms',
    sourceRef: 'policy:terms',
    patterns: [/terms|conditions|నిబంధన/i],
    en: 'The published Terms & Conditions govern use of BookOurSpace. You can read them from Profile → Terms and Conditions or the public /terms page.',
    te: 'BookOurSpace వినియోగం ప్రచురిత నిబంధనలు & షరతుల ద్వారా నియంత్రించబడుతుంది. Profile → Terms and Conditions లేదా /terms పేజీలో చదవవచ్చు.',
  },
];

function runPolicySpecialist(state: AgentState): void {
  const topic = POLICY_TOPICS.find((entry) => entry.patterns.some((pattern) => pattern.test(state.query)));
  if (!topic) {
    state.answer = state.language === 'te'
      ? 'ఏ విధానం గురించి అడుగుతున్నారో స్పష్టంగా చెప్పండి: రీఫండ్, రద్దు, చెల్లింపు, గోప్యత లేదా నిబంధనలు.'
      : 'Tell me which policy you mean: refunds, cancellation, payments, privacy or terms.';
    state.insufficientEvidence = true;
    return;
  }
  state.answer = state.language === 'te' ? topic.te : topic.en;
  state.sources = [{ listingId: '', sourceRef: topic.sourceRef, title: topic.topic }];
}

function runSupportSpecialist(state: AgentState): void {
  state.escalationRecommended = true;
  state.answer = state.language === 'te'
    ? 'మీ సమస్యను మానవ సహాయ బృందానికి పంపవచ్చు. దయచేసి వివరాలు మరియు బుకింగ్ సూచనను జోడించి escalation అభ్యర్థనను సృష్టించండి; ఏ ఏజెంట్ కూడా రీఫండ్ లేదా బుకింగ్‌ను స్వయంగా ఆమోదించదు.'
    : 'I can raise this to the human support team. Add the details and the booking reference, then create an escalation; no agent can approve a refund or booking on its own.';
  state.sources = [{ listingId: '', sourceRef: 'policy:support-escalation', title: 'human support escalation' }];
}

function runBookingSpecialist(state: AgentState): void {
  const first = state.selected[0];
  const stepEn = first
    ? `To book ${first.title}: 1) open the listing and choose dates/guests, 2) review the server-computed quote, 3) pay through the configured provider, 4) the server confirms the booking only after it verifies settlement. Chat cannot hold inventory or confirm a booking.`
    : 'To book: open a published listing, choose dates/guests, review the server quote, then pay through the configured provider. Confirmation happens only after the server verifies settlement.';
  const stepTe = first
    ? `${first.title} బుక్ చేయడానికి: 1) లిస్టింగ్ తెరిచి తేదీలు/అతిథులను ఎంచుకోండి, 2) సర్వర్ లెక్కించిన కోట్ చూడండి, 3) కాన్ఫిగర్ చేసిన ప్రొవైడర్ ద్వారా చెల్లించండి, 4) సర్వర్ ధృవీకరించిన తర్వాతే బుకింగ్ నిర్ధారించబడుతుంది. చాట్ ఇన్వెంటరీని హోల్డ్ చేయలేదు.`
    : 'బుక్ చేయడానికి: ప్రచురిత లిస్టింగ్ తెరిచి తేదీలు/అతిథులను ఎంచుకోండి, సర్వర్ కోట్ చూడండి, ప్రొవైడర్ ద్వారా చెల్లించండి. సర్వర్ ధృవీకరించిన తర్వాతే నిర్ధారణ.';
  state.answer = state.language === 'te' ? stepTe : stepEn;
}

function validateRecommendations(selected: RagListing[], reasons: Record<string, string[]>): MultiAgentSearchResponse['recommendations'] {
  const recommendations: MultiAgentSearchResponse['recommendations'] = [];
  for (const item of selected) {
    if (!item.id || !item.title) continue;
    const score = Math.min(99, Math.max(50, 60 + (reasons[item.id]?.length ?? 0) * 7));
    if (!Number.isFinite(score)) continue;
    recommendations.push({
      listingId: safeText(item.id, 160),
      title: safeText(item.title, 200),
      score,
      whyItMatches: (reasons[item.id] ?? []).slice(0, 6),
      sourceRef: item.sourceRef || `listing:${item.id}`,
    });
  }
  return recommendations;
}

export async function runMultiAgentSearch(input: MultiAgentSearchRequest): Promise<MultiAgentSearchResponse> {
  const requestId = crypto.randomUUID();
  const query = safeText(input.query, MAX_QUERY_LENGTH);
  const language = input.language === 'te' ? 'te' : 'en';
  const filters = input.filters ?? {};

  let plan = validatePlan(classifyIntent({
    query,
    language,
    filters,
    hasCandidates: (input.candidates?.length ?? 0) > 0,
  }));

  const state: AgentState = {
    requestId, query, language,
    intent: plan.intent,
    plan,
    filters,
    candidates: [], eligible: [], selected: [], reasons: {}, sources: [],
    answer: '', traces: [], warnings: [], insufficientEvidence: false, escalationRecommended: false,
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
    state.candidates = state.candidates.filter((item) => item.published !== false && item.id);
  });

  await trace(state, 'security', async () => {
    const authorized = input.authorizeListing
      ? await Promise.all(state.candidates.map(async (item) => [item, await input.authorizeListing!(item)] as const))
      : state.candidates.map((item) => [item, true] as const);
    state.candidates = authorized.filter(([, allowed]) => allowed).map(([item]) => item);
    if (!state.candidates.length && intentNeedsListingRetrieval(state.intent)) {
      state.warnings.push('No authorized published listings were available.');
    }
  });

  // Knowledge-only intents never load or filter the listing inventory.
  if (!intentNeedsListingRetrieval(state.intent)) {
    const specialist = state.intent === 'policy' ? 'policy' : 'support';
    await trace(state, specialist, () => {
      if (state.intent === 'policy') runPolicySpecialist(state);
      else runSupportSpecialist(state);
    });
  } else {
    // Deterministic hard constraints apply to every listing intent.
    state.candidates = state.candidates.filter((item) => applyHardFilters(item, filters, query));

    if (plan.specialists.includes('search')) {
      await trace(state, 'search', () => {
        const words = queryWords(query);
        state.candidates = state.candidates.filter((item) => words.length === 0 || words.some((word) => searchable(item).includes(word)));
      });
    }
    if (plan.specialists.includes('location')) {
      await trace(state, 'location', () => {
        const city = safeText(filters.city, 80).toLowerCase();
        const area = safeText(filters.area, 100).toLowerCase();
        if (!city && !area) return;
        state.candidates = state.candidates.filter((item) => (!city || searchable(item).includes(city)) && (!area || searchable(item).includes(area)));
      });
    }
    if (plan.specialists.includes('pricing')) {
      await trace(state, 'pricing', () => {
        const budget = maxBudget(filters, query);
        if (budget) state.candidates = state.candidates.filter((item) => !item.price || item.price <= budget);
      });
    }
    if (plan.specialists.includes('availability')) {
      await trace(state, 'availability', () => {
        if (filters.availableOnly === true) state.candidates = state.candidates.filter((item) => item.available !== false);
      });
    }

    state.eligible = state.candidates;

    if (plan.specialists.includes('recommendation')) {
      await trace(state, 'recommendation', () => {
        const words = queryWords(query);
        const capacity = requestedCapacity(filters, query);
        const amenities = requiredAmenities(filters);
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
    }

    if (plan.specialists.includes('booking')) {
      await trace(state, 'booking', () => {
        state.selected = state.selected.slice(0, 3);
        runBookingSpecialist(state);
      });
    }

    if (plan.specialists.includes('listing_information')) {
      await trace(state, 'listing_information', () => {
        state.sources = state.selected.map((item) => ({ listingId: item.id, title: item.title, sourceRef: item.sourceRef || `listing:${item.id}` }));
        if (state.answer) return;
        const first = state.selected[0];
        state.answer = first
          ? language === 'te' ? `మీ అభ్యర్థనకు సరిపోయే ${state.selected.length} ఎంపికలను కనుగొన్నాను. మొదటి ఎంపిక: ${first.title}.` : `I found ${state.selected.length} grounded option${state.selected.length === 1 ? '' : 's'} for your request. Top match: ${first.title}.`
          : language === 'te' ? 'మీ అభ్యర్థనకు సరిపోయే ప్రచురిత ఎంపికలు కనబడలేదు.' : 'I could not find an authorized published listing matching those filters.';
        if (!first) state.insufficientEvidence = true;
      });
    }
  }

  const recommendations = validateRecommendations(state.selected, state.reasons);
  const clarifyingQuestions = state.selected.length === 0
    && intentNeedsListingRetrieval(state.intent)
    && (!maxBudget(filters, query) || !requestedCapacity(filters, query))
    ? [state.language === 'te' ? 'మీ బడ్జెట్ మరియు అవసరమైన సామర్థ్యాన్ని చెప్పగలరా?' : 'What budget and minimum capacity should I use?']
    : [];
  const comparison = state.selected.map((item) => ({ listingId: item.id, title: item.title, price: item.price, rating: item.rating, capacity: item.capacity, amenities: item.amenities ?? [], availability: item.available }));

  return {
    ok: true,
    requestId,
    intent: state.intent,
    specialists: plan.specialists,
    answer: state.answer,
    recommendations,
    comparison,
    clarifyingQuestions,
    sources: state.sources,
    trace: state.traces,
    warnings: state.warnings,
    insufficientEvidence: state.insufficientEvidence,
    escalationRecommended: state.escalationRecommended,
    tokenUsage: state.tokenUsage,
  };
}
