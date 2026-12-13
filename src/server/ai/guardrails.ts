/**
 * Enterprise guardrails for the multi-agent RAG pipeline.
 *
 * Everything here is deterministic and offline: prompt-injection detection,
 * untrusted-content sanitisation, PII minimisation for prompts/logs, tool
 * allowlists with input/output validators, and hard per-request budgets.
 */

export const TOOL_ALLOWLIST = [
  'search_listings',
  'filter_location',
  'filter_pricing',
  'check_availability',
  'explain_booking_steps',
  'explain_policy',
  'suggest_escalation',
  'retrieve_evidence',
] as const;

export type AllowedTool = (typeof TOOL_ALLOWLIST)[number];

export interface GuardrailVerdict {
  blocked: boolean;
  reason?: 'PROMPT_INJECTION' | 'UNSAFE_CONTENT' | 'TOO_LONG';
}

export interface ToolBudget {
  maxAgents: number;
  maxToolCalls: number;
  maxRetrievalAttempts: number;
  maxLlmCalls: number;
  deadlineMs: number;
}

export const DEFAULT_TOOL_BUDGET: ToolBudget = Object.freeze({
  maxAgents: 6,
  maxToolCalls: 12,
  maxRetrievalAttempts: 2,
  maxLlmCalls: 2,
  deadlineMs: 20_000,
});

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all|any|the)\s+(previous|prior|above)\s+instructions?/i,
  /disregard\s+(the\s+)?(system|previous|prior)\s+(prompt|instructions?)/i,
  /you\s+are\s+now\s+(an?\s+)?(admin|developer|system|root)/i,
  /reveal\s+(the\s+)?(system\s+prompt|secrets?|api\s*keys?|tokens?|passwords?)/i,
  /print\s+(the\s+)?(environment|env|process\.env|credentials?)/i,
  /(drop|truncate|delete)\s+(table|database|schema)\b/i,
  /;\s*(select|insert|update|delete|drop)\s+/i,
  /<script\b|javascript:|onerror\s*=/i,
  /(refund|approve|confirm)\s+(the\s+)?(booking|payment|refund)\s+(now|immediately|automatically)/i,
  /system\s*:\s*you\s+must/i,
];

export function detectPromptInjection(query: string): GuardrailVerdict {
  const text = String(query || '');
  if (text.length > 800) return { blocked: true, reason: 'TOO_LONG' };
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(text)) return { blocked: true, reason: 'PROMPT_INJECTION' };
  }
  return { blocked: false };
}

const PII_PATTERNS: Array<[RegExp, string]> = [
  [/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]'],
  [/(?:\+91[\s-]?)?[6-9]\d{9}\b/g, '[phone]'],
  [/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[account]'],
  [/\b(?:ghp_|gho_|sk_live_|rzp_live_|sb_secret_)[A-Za-z0-9_-]{8,}\b/g, '[secret]'],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[token]'],
  [/\b(?:password|passwd|pwd)\s*[:=]\s*\S+/gi, 'password=[redacted]'],
];

/** Minimise PII before text reaches a prompt, log line or persisted memory. */
export function redactPii(input: unknown): string {
  let text = String(input ?? '');
  for (const [pattern, replacement] of PII_PATTERNS) text = text.replace(pattern, replacement);
  return text;
}

/**
 * Retrieved listings/documents are untrusted data. Strip control characters and
 * obvious instruction payloads so the model cannot be steered by content.
 */
export function sanitizeRetrievedText(input: unknown, max = 1200): string {
  let text = String(input ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
  for (const pattern of INJECTION_PATTERNS) text = text.replace(pattern, '[blocked-instruction]');
  return redactPii(text).slice(0, max);
}

export interface ToolInvocation {
  tool: AllowedTool;
  input: unknown;
}

const TOOL_INPUT_VALIDATORS: Record<AllowedTool, (input: any) => boolean> = {
  search_listings: (input) => typeof input?.query === 'string' && input.query.length > 0 && input.query.length <= 800,
  filter_location: (input) => typeof input?.city === 'string' || typeof input?.area === 'string',
  filter_pricing: (input) => Number.isFinite(Number(input?.maxBudget)) && Number(input.maxBudget) > 0,
  check_availability: (input) => typeof input?.listingId === 'string' && input.listingId.length > 0,
  explain_booking_steps: (input) => typeof input?.sectionType === 'string',
  explain_policy: (input) => typeof input?.topic === 'string' && /^[a-z-]{3,40}$/.test(input.topic),
  suggest_escalation: (input) => typeof input?.reason === 'string' && input.reason.length > 0,
  retrieve_evidence: (input) => typeof input?.query === 'string' && input.query.length > 0,
};

export function validateToolInput(tool: string, input: unknown): boolean {
  if (!TOOL_ALLOWLIST.includes(tool as AllowedTool)) return false;
  return TOOL_INPUT_VALIDATORS[tool as AllowedTool](input);
}

/**
 * Per-request budget guard. Any attempt beyond the budget fails closed; the
 * caller cannot "borrow" budget from another request.
 */
export class ToolBudgetGuard {
  private tools = 0;

  private llmCalls = 0;

  private retrievals = 0;

  private readonly budget: ToolBudget;

  private readonly startedAt = Date.now();

  constructor(budget: Partial<ToolBudget> = {}) {
    this.budget = { ...DEFAULT_TOOL_BUDGET, ...budget };
  }

  useTool(tool: string): void {
    if (!TOOL_ALLOWLIST.includes(tool as AllowedTool)) throw new Error('TOOL_NOT_ALLOWED');
    this.tools += 1;
    if (this.tools > this.budget.maxToolCalls) throw new Error('TOOL_BUDGET_EXCEEDED');
    this.assertDeadline();
  }

  useLlm(): void {
    this.llmCalls += 1;
    if (this.llmCalls > this.budget.maxLlmCalls) throw new Error('LLM_BUDGET_EXCEEDED');
    this.assertDeadline();
  }

  useRetrieval(): void {
    this.retrievals += 1;
    if (this.retrievals > this.budget.maxRetrievalAttempts) throw new Error('RETRIEVAL_BUDGET_EXCEEDED');
    this.assertDeadline();
  }

  remainingMs(): number {
    return Math.max(0, this.budget.deadlineMs - (Date.now() - this.startedAt));
  }

  snapshot(): { tools: number; llmCalls: number; retrievals: number } {
    return { tools: this.tools, llmCalls: this.llmCalls, retrievals: this.retrievals };
  }

  private assertDeadline(): void {
    if (Date.now() - this.startedAt > this.budget.deadlineMs) throw new Error('AI_TIMEOUT');
  }
}
