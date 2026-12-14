/**
 * Supabase Edge Function entrypoint: BookOurSpace no-GCP API gateway.
 *
 * Deploy with Supabase CLI (owner-approved only). Set secrets:
 *   SUPABASE_URL, SUPABASE_ANON_KEY (auto-provided by Supabase),
 *   BOS_EDGE_DATABASE_URL (Supavisor transaction-pooler URI, server only),
 *   BOS_SERVER_HMAC_SECRET (>=32 chars, rate-limit bucket HMAC),
 *   optional provider/sandbox/CORS values documented in the implementation report.
 */
import { createGatewayRuntime } from './runtime.ts';
import type { GatewayEnv } from './handler.ts';

const env = Deno.env.toObject() as unknown as GatewayEnv;
const gateway = createGatewayRuntime(env);

Deno.serve(async (request) => {
  try {
    return await gateway(request);
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'EDGE_GATEWAY_UNAVAILABLE' }), {
      status: 503,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
});
