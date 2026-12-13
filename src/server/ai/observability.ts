import { redactPii } from './guardrails.ts';

/**
 * Dependency-free observability for the AI pipeline: bounded in-memory metrics
 * and a redacted recent-event ring. No paid tracing, no external exporter.
 */

export interface AiObservation {
  requestId: string;
  conversationId?: string;
  intent: string;
  specialists: string[];
  retrieval: {
    provider: string;
    attempts: number;
    candidates: number;
    topScore: number;
    rewritten: boolean;
  };
  llmCalls: number;
  latencyMs: number;
  retries: number;
  outcome: 'answered' | 'insufficient_evidence' | 'policy_answer' | 'support_answer' | 'escalated' | 'failed';
  failureReason?: string;
  escalationId?: string;
  evaluationScore?: number;
}

const MAX_RECENT = 200;

interface Metrics {
  requests: number;
  answered: number;
  insufficientEvidence: number;
  failures: number;
  escalations: number;
  retries: number;
  byIntent: Record<string, number>;
  latencyBuckets: Record<string, number>;
  failureReasons: Record<string, number>;
  outcomes: Record<string, number>;
}

function emptyMetrics(): Metrics {
  return {
    requests: 0,
    answered: 0,
    insufficientEvidence: 0,
    failures: 0,
    escalations: 0,
    retries: 0,
    byIntent: {},
    latencyBuckets: {},
    failureReasons: {},
    outcomes: {},
  };
}

let metrics: Metrics = emptyMetrics();
const recent: AiObservation[] = [];

function bucketFor(latencyMs: number): string {
  if (latencyMs < 250) return 'lt250ms';
  if (latencyMs < 1000) return 'lt1s';
  if (latencyMs < 3000) return 'lt3s';
  if (latencyMs < 10000) return 'lt10s';
  return 'gte10s';
}

/** Strip anything that could leak a credential or personal identifier. */
export function redactObservation(observation: AiObservation): AiObservation {
  return {
    ...observation,
    intent: redactPii(observation.intent).slice(0, 40),
    failureReason: observation.failureReason
      ? redactPii(observation.failureReason).replace(/[^A-Za-z0-9_:-]/g, '').slice(0, 80)
      : undefined,
    escalationId: observation.escalationId,
    retrieval: { ...observation.retrieval },
    specialists: observation.specialists.slice(0, 8).map((agent) => redactPii(agent).slice(0, 40)),
  };
}

export function recordAiObservation(input: AiObservation): AiObservation {
  const observation = redactObservation(input);
  metrics.requests += 1;
  metrics.byIntent[observation.intent] = (metrics.byIntent[observation.intent] ?? 0) + 1;
  metrics.outcomes[observation.outcome] = (metrics.outcomes[observation.outcome] ?? 0) + 1;
  metrics.latencyBuckets[bucketFor(observation.latencyMs)] = (metrics.latencyBuckets[bucketFor(observation.latencyMs)] ?? 0) + 1;
  metrics.retries += observation.retries;
  if (observation.outcome === 'answered') metrics.answered += 1;
  if (observation.outcome === 'insufficient_evidence') metrics.insufficientEvidence += 1;
  if (observation.outcome === 'escalated') metrics.escalations += 1;
  if (observation.outcome === 'failed') {
    metrics.failures += 1;
    const reason = observation.failureReason || 'UNKNOWN';
    metrics.failureReasons[reason] = (metrics.failureReasons[reason] ?? 0) + 1;
  }
  recent.push(observation);
  while (recent.length > MAX_RECENT) recent.shift();
  // Structured, redacted operational log line (no payloads, no identities).
  if (process.env.NODE_ENV !== 'test') {
    console.info('[ai] ' + JSON.stringify({
      requestId: observation.requestId,
      intent: observation.intent,
      outcome: observation.outcome,
      latencyMs: observation.latencyMs,
      retries: observation.retries,
      agents: observation.specialists.length,
      candidates: observation.retrieval.candidates,
      failure: observation.failureReason,
    }));
  }
  return observation;
}

export function getAiMetrics(): { metrics: Metrics; recent: AiObservation[] } {
  return {
    metrics: JSON.parse(JSON.stringify(metrics)),
    recent: recent.map((observation) => ({ ...observation })),
  };
}

export function resetAiMetricsForTests(): void {
  metrics = emptyMetrics();
  recent.length = 0;
}
