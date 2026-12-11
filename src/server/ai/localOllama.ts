export interface OllamaLlmConfig { baseUrl?: string; model?: string; timeoutMs?: number; retries?: number; numPredict?: number; }
export interface OllamaLlm { readonly model: string; checkAvailable(): Promise<void>; generate(prompt: string, system?: string): Promise<string>; }
export function createOllamaLlm(config: OllamaLlmConfig = {}): OllamaLlm {
  const baseUrl = (config.baseUrl ?? 'http://127.0.0.1:11434').replace(/\/$/, '');
  const model = config.model ?? 'qwen2.5:3b'; const timeoutMs = config.timeoutMs ?? 30000; const retries = Math.max(0, Math.min(config.retries ?? 1, 2)); const numPredict = Math.max(32, Math.min(config.numPredict ?? 220, 1024));
  async function checkAvailable() {
    const response = await fetch(`${baseUrl}/api/tags`, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`OLLAMA_HTTP_${response.status}`);
    const body = await response.json() as { models?: Array<{ name?: string; model?: string }> };
    if (!(body.models ?? []).some((item) => item.name === model || item.model === model)) throw new Error('OLLAMA_LLM_MODEL_UNAVAILABLE');
  }
  async function generate(prompt: string, system?: string) {
    let last: unknown;
    for (let attempt = 0; attempt <= retries; attempt += 1) try {
      const messages = [...(system ? [{ role: 'system', content: system }] : []), { role: 'user', content: prompt }];
      const response = await fetch(`${baseUrl}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model, messages, stream: false, options: { temperature: 0.1, num_predict: numPredict } }), signal: AbortSignal.timeout(timeoutMs) });
      if (!response.ok) throw new Error(`OLLAMA_LLM_HTTP_${response.status}`);
      const body = await response.json() as { message?: { content?: string } }; const text = body.message?.content?.trim();
      if (!text) throw new Error('OLLAMA_LLM_EMPTY_RESPONSE'); return text;
    } catch (error) { last = error; if (attempt < retries) await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1))); }
    throw last instanceof Error ? last : new Error('OLLAMA_LLM_UNAVAILABLE');
  }
  return { model, checkAvailable, generate };
}
