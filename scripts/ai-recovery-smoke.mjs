#!/usr/bin/env node
const ollama = process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434';
const result = { ollama: { url: ollama }, api: { executed: false }, productionTouched: false };
try { const response = await fetch(`${ollama.replace(/\/$/, '')}/api/tags`, { signal: AbortSignal.timeout(3000) }); result.ollama.status = response.status; result.ollama.available = response.ok; } catch (error) { result.ollama.available = false; result.ollama.error = error instanceof Error ? error.name : 'error'; }
if (process.env.BOS_RECOVERY_BASE_URL) { result.api.executed = true; try { const response = await fetch(`${process.env.BOS_RECOVERY_BASE_URL.replace(/\/$/, '')}/api/ai/multi-agent-search`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: 'recovery probe' }), signal: AbortSignal.timeout(5000) }); result.api.status = response.status; } catch (error) { result.api.error = error instanceof Error ? error.name : 'error'; } }
console.log(JSON.stringify(result, null, 2));
