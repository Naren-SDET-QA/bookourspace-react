import type { AgentName } from './multiAgentRag';

/**
 * Deterministic supervisor: classifies the customer's intent and decides which
 * specialists may run. No model call is involved, so routing is free, fast and
 * reproducible, and it prevents unnecessary agent execution (a policy question
 * never triggers listing retrieval, a support request never runs pricing).
 */

export type Intent =
  | 'discovery'
  | 'location'
  | 'pricing'
  | 'booking_assistance'
  | 'policy'
  | 'support';

export interface SupervisorPlan {
  intent: Intent;
  specialists: AgentName[];
  confidence: number;
  reason: string;
  budgets: {
    maxAgents: number;
    timeoutMs: number;
    maxRetries: number;
  };
}

export interface SupervisorInput {
  query: string;
  language?: 'en' | 'te';
  filters?: Record<string, unknown>;
  hasCandidates?: boolean;
}

const INTENT_RULES: Array<{ intent: Intent; patterns: RegExp[]; weight: number }> = [
  {
    intent: 'policy',
    weight: 3,
    patterns: [
      /refund|cancellation|cancel\s+policy|terms|privacy|policy|cookie|legal|chargeback/i,
      /రీఫండ్|రద్దు|నిబంధన|గోప్యత|విధాన/i,
    ],
  },
  {
    intent: 'support',
    weight: 3,
    patterns: [
      /human|agent|support|complaint|escalat|speak to|talk to|manager|issue|problem|not working|help me/i,
      /మనిషి|సహాయం|ఫిర్యాదు|సమస్య|ఎస్కలేషన్/i,
    ],
  },
  {
    intent: 'booking_assistance',
    weight: 2,
    patterns: [
      /book|reserve|reservation|availability|available|check-?in|checkout|pay|payment|upi|confirm/i,
      /బుక్|బుకింగ్|రిజర్వ్|అందుబాటు|చెల్లింపు|టికెట్/i,
    ],
  },
  {
    intent: 'pricing',
    weight: 2,
    patterns: [
      /price|pricing|cost|fee|fees|cheap|budget|under|below|discount|quote|rate/i,
      /ధర|ఖర్చు|బడ్జెట్|రేటు|తగ్గింపు/i,
    ],
  },
  {
    intent: 'location',
    weight: 2,
    patterns: [
      /\bnear\b|nearby|location|locality|area|city|distance|directions|where is|map/i,
      /దగ్గర|ప్రాంతం|నగరం|ప్రదేశం|దూరం/i,
    ],
  },
  {
    intent: 'discovery',
    weight: 1,
    patterns: [/find|show|search|list|looking for|need|recommend|best|options/i, /కనుగొన|చూపించు|కావాలి|ఉత్తమ/i],
  },
];

const SPECIALISTS: Record<Intent, AgentName[]> = {
  discovery: ['search', 'recommendation', 'listing_information'],
  location: ['location', 'search', 'recommendation', 'listing_information'],
  pricing: ['pricing', 'recommendation', 'listing_information'],
  booking_assistance: ['availability', 'booking', 'listing_information'],
  policy: ['policy'],
  support: ['support'],
};

export const MAX_AGENTS_PER_REQUEST = 6;
export const SUPERVISOR_TIMEOUT_MS = 1500;
export const SUPERVISOR_MAX_RETRIES = 1;

/** Intents that require published-listing evidence. Policy/support are knowledge-only. */
export function intentNeedsListingRetrieval(intent: Intent): boolean {
  return intent !== 'policy' && intent !== 'support';
}

export function classifyIntent(input: SupervisorInput): SupervisorPlan {
  const query = String(input.query || '').slice(0, 800);
  const scores = new Map<Intent, number>();
  const reasons: string[] = [];
  for (const rule of INTENT_RULES) {
    let hits = 0;
    for (const pattern of rule.patterns) {
      if (pattern.test(query)) hits += 1;
    }
    if (hits > 0) {
      scores.set(rule.intent, (scores.get(rule.intent) ?? 0) + hits * rule.weight);
      reasons.push(`${rule.intent}:${hits}`);
    }
  }
  // A query with explicit constraints but no intent keyword is still a discovery
  // request when candidates or filters exist.
  const filters = input.filters || {};
  if (scores.size === 0) {
    scores.set('discovery', input.hasCandidates || Object.keys(filters).length > 0 ? 1 : 1);
  }
  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const intent = ranked[0][0];
  const total = ranked.reduce((sum, [, score]) => sum + score, 0);
  const confidence = Math.max(0.3, Math.min(0.99, ranked[0][1] / total));
  const specialists = SPECIALISTS[intent].slice(0, MAX_AGENTS_PER_REQUEST);
  return {
    intent,
    specialists,
    confidence: Number(confidence.toFixed(2)),
    reason: reasons.length ? reasons.join(',') : 'default:discovery',
    budgets: {
      maxAgents: Math.max(specialists.length + 1, 2),
      timeoutMs: SUPERVISOR_TIMEOUT_MS,
      maxRetries: SUPERVISOR_MAX_RETRIES,
    },
  };
}

/** Validate a plan before execution; never trust a caller-supplied plan blindly. */
export function validatePlan(plan: SupervisorPlan): SupervisorPlan {
  if (!SPECIALISTS[plan.intent]) throw new Error('SUPERVISOR_INVALID_INTENT');
  const allowed = new Set<AgentName>(SPECIALISTS[plan.intent]);
  const specialists = plan.specialists.filter((agent) => allowed.has(agent));
  if (specialists.length === 0) throw new Error('SUPERVISOR_EMPTY_ROUTE');
  if (specialists.length > MAX_AGENTS_PER_REQUEST) throw new Error('SUPERVISOR_AGENT_BUDGET_EXCEEDED');
  if (plan.budgets.timeoutMs < 100 || plan.budgets.timeoutMs > 10_000) throw new Error('SUPERVISOR_INVALID_TIMEOUT');
  if (plan.budgets.maxRetries < 0 || plan.budgets.maxRetries > 2) throw new Error('SUPERVISOR_INVALID_RETRIES');
  return { ...plan, specialists, budgets: { ...plan.budgets, maxAgents: specialists.length + 1 } };
}
