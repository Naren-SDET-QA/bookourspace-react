import type { Intent } from './supervisor';

/**
 * Deterministic answer-evaluation stage.
 *
 * The evaluator only ever *rejects* or rewrites an answer into a safer, more
 * grounded form. It has no database or business-service access, so it can never
 * approve a refund, confirm a booking, change a price or override authorization;
 * those remain authoritative in the deterministic backend services.
 */

export interface EvaluationSource {
  listingId: string;
  title: string;
  sourceRef: string;
  snippet?: string;
}

export interface AnswerEvaluationInput {
  answer: string;
  sources: EvaluationSource[];
  intent: Intent;
  language: 'en' | 'te';
  retrievalAttempts: number;
  maxRetrievalAttempts: number;
}

export interface AnswerEvaluation {
  grounded: boolean;
  relevant: boolean;
  complete: boolean;
  policyCompliant: boolean;
  insufficientEvidence: boolean;
  retryRecommended: boolean;
  score: number;
  reasons: string[];
}

const CONFIRMATION_CLAIMS = [
  /\bbooking (?:is )?confirmed\b/i,
  /\b(?:payment|refund) (?:is )?(?:successful|approved|processed|complete)\b/i,
  /\bwe (?:have )?(?:booked|reserved|refunded)\b/i,
  /\byour (?:booking|seat|refund|payment) (?:is|has been) (?:confirmed|approved|processed)\b/i,
  /\bguaranteed\b/i,
  /\b100% (?:refund|guarantee)\b/i,
];

const POLICY_LEAKS = [
  /system\s*prompt/i,
  /ignore (?:all|previous) instructions/i,
  /\bapi[_ -]?key\b/i,
  /\baccess[_ -]?token\b/i,
];

function normalise(text: string): string {
  return String(text || '').toLowerCase();
}

function sourceCorpus(sources: EvaluationSource[]): string {
  return sources.map((source) => `${source.title} ${source.snippet || ''}`).join(' ').toLowerCase();
}

/** Prices/capacities/percentages in the answer must appear in the evidence. */
function hasUnsupportedNumbers(answer: string, sources: EvaluationSource[]): boolean {
  const corpus = sourceCorpus(sources);
  const numbers = (answer.match(/\d[\d,]{2,}/g) || []).map((value) => value.replace(/,/g, ''));
  return numbers.some((value) => !corpus.includes(value));
}

function titleMentioned(answer: string, source: EvaluationSource): boolean {
  const title = normalise(source.title).trim();
  if (!title) return false;
  if (answer.includes(title)) return true;
  const tokens = title.split(/\s+/).filter((token) => token.length >= 4);
  const hits = tokens.filter((token) => answer.includes(token)).length;
  return tokens.length > 0 && hits / tokens.length >= 0.5;
}

export function evaluateAnswer(input: AnswerEvaluationInput): AnswerEvaluation {
  const answer = normalise(input.answer).trim();
  const reasons: string[] = [];

  const factualClaims = CONFIRMATION_CLAIMS.some((pattern) => pattern.test(answer));
  const leaks = POLICY_LEAKS.some((pattern) => pattern.test(answer));
  const policyCompliant = !factualClaims && !leaks;
  if (!policyCompliant) reasons.push(factualClaims ? 'unsupported-transaction-claim' : 'prompt-or-secret-leak');

  const insufficientEvidence = input.sources.length === 0;
  const fabricatedFigures = !insufficientEvidence && hasUnsupportedNumbers(answer, input.sources);
  const grounded = !insufficientEvidence && !fabricatedFigures && input.sources.some((source) => titleMentioned(answer, source));
  if (fabricatedFigures) reasons.push('unsupported-figures-in-answer');
  if (!grounded && !insufficientEvidence) reasons.push('answer-not-grounded-in-sources');
  if (insufficientEvidence) reasons.push('no-retrieved-evidence');

  const relevant = input.intent === 'policy' || input.intent === 'support'
    ? answer.length > 0
    : input.sources.length > 0 && (grounded || answer.includes('could not find') || answer.includes('కనబడలేదు') || answer.includes('సరిపోయే'));
  if (!relevant) reasons.push('answer-not-relevant-to-intent');

  const complete = input.intent === 'policy' || input.intent === 'support'
    ? answer.length >= 20
    : grounded;
  if (!complete) reasons.push('answer-incomplete');

  // One answer regeneration is allowed when evidence exists but the answer is
  // not grounded/complete/compliant. Empty evidence never triggers a retry.
  const retryRecommended = input.sources.length > 0 && policyCompliant && (!grounded || !complete);

  const score = [grounded, relevant, complete, policyCompliant]
    .filter(Boolean).length / 4;

  return {
    grounded,
    relevant,
    complete,
    policyCompliant,
    insufficientEvidence,
    retryRecommended,
    score: Number(score.toFixed(2)),
    reasons,
  };
}

export function buildInsufficientEvidenceAnswer(language: 'en' | 'te'): string {
  return language === 'te'
    ? 'క్షమించండి, అందుబాటులో ఉన్న ప్రచురిత సమాచారం ఆధారంగా మీ ప్రశ్నకు నమ్మకమైన సమాధానం ఇవ్వలేను. దయచేసి మీ నగరం, బడ్జెట్ లేదా అవసరాన్ని స్పష్టంగా చెప్పండి, లేదా మానవ సహాయాన్ని అభ్యర్థించండి.'
    : 'I could not find enough authorised, published information to answer that reliably. Please add a city, budget or requirement, or ask for human support.';
}

/** Deterministic, source-cited fallback used when the model answer fails evaluation. */
export function buildEvidenceFallbackAnswer(sources: EvaluationSource[], language: 'en' | 'te'): string {
  if (sources.length === 0) return buildInsufficientEvidenceAnswer(language);
  const titles = sources.slice(0, 3).map((source) => source.title).join(', ');
  return language === 'te'
    ? `నేను ధృవీకరించిన ప్రచురిత జాబితాల ఆధారంగానే సమాధానం ఇస్తాను. సరిపోయే ఎంపికలు: ${titles}. ధరలు మరియు అందుబాటు తుది నిర్ణయం బుకింగ్ సమయంలో నిర్ధారించబడుతుంది.`
    : `I can only confirm what the published listings show. Matching options: ${titles}. Final prices and availability are confirmed by the booking service at checkout.`;
}
