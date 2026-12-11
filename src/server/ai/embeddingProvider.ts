import crypto from 'node:crypto';

export interface EmbeddingProvider {
  readonly model: string;
  readonly dimensions: number;
  embed(texts: string[]): Promise<number[][]>;
}

export interface EmbeddingProviderConfig {
  provider?: 'ollama' | 'deterministic';
  baseUrl?: string;
  model?: string;
  dimensions?: number;
  timeoutMs?: number;
  retries?: number;
}

function deterministicEmbedding(text: string, dimensions: number): number[] {
  const output = new Array<number>(dimensions).fill(0);
  const digest = crypto.createHash('sha256').update(text).digest();
  for (let index = 0; index < dimensions; index += 1) output[index] = ((digest[index % digest.length] / 255) * 2) - 1;
  return output;
}

export function createEmbeddingProvider(config: EmbeddingProviderConfig = {}): EmbeddingProvider {
  const provider = config.provider ?? 'ollama';
  const dimensions = config.dimensions ?? 768;
  const model = config.model ?? (provider === 'deterministic' ? 'deterministic-fixture-v1' : 'nomic-embed-text');
  if (provider === 'deterministic') {
    return { model, dimensions, async embed(texts) { return texts.map((text) => deterministicEmbedding(text, dimensions)); } };
  }
  const baseUrl = (config.baseUrl ?? 'http://127.0.0.1:11434').replace(/\/$/, '');
  const timeoutMs = config.timeoutMs ?? 15000;
  const retries = Math.max(0, Math.min(config.retries ?? 2, 3));
  return {
    model,
    dimensions,
    async embed(texts) {
      let last: unknown;
      for (let attempt = 0; attempt <= retries; attempt += 1) try {
        const response = await fetch(`${baseUrl}/api/embed`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model, input: texts }), signal: AbortSignal.timeout(timeoutMs) });
        if (!response.ok) throw new Error(`OLLAMA_EMBED_HTTP_${response.status}`);
        const body = await response.json() as { embeddings?: number[][] };
        const embeddings = body.embeddings ?? [];
        if (embeddings.length !== texts.length || embeddings.some((item) => item.length !== dimensions)) throw new Error('OLLAMA_EMBED_INVALID_RESPONSE');
        return embeddings;
      } catch (error) { last = error; if (attempt < retries) await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1))); }
      throw last instanceof Error ? last : new Error('OLLAMA_EMBED_UNAVAILABLE');
    },
  };
}

export function embeddingContentHash(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}
