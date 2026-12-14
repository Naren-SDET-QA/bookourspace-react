import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const boundary = read('supabase/functions/_shared/edge-boundary.ts');
const register = read('supabase/functions/register-device-token/index.ts');
const send = read('supabase/functions/send-push-notification/index.ts');
const booking = read('supabase/functions/booking-command/index.ts');
const admin = read('supabase/functions/admin-command/index.ts');

test('shared Edge boundary enforces proxy secret, exact CORS allowlist, trusted IP and DB rate limit', () => {
  for (const marker of [/x-bos-edge-proxy-secret/, /DIRECT_INVOCATION_FORBIDDEN/, /EDGE_PROXY_SECRET_NOT_CONFIGURED/, /BOS_EDGE_ALLOWED_ORIGINS/, /x-bos-client-ip/, /private\.consume_api_rate_limit/, /RATE_LIMITED/, /RATE_LIMIT_SERVICE_UNAVAILABLE/, /ORIGIN_NOT_ALLOWED/]) {
    assert.match(boundary, marker);
  }
  assert.doesNotMatch(boundary, /access-control-allow-origin['"]\s*:\s*['"]\*/);
  assert.doesNotMatch(boundary, /SUPABASE_SERVICE_ROLE_KEY|SUPABASE_SECRET_KEY/);
  assert.match(boundary, /set local role service_role/);
});

test('all four independently exposed Edge Functions use the shared trusted boundary', () => {
  for (const [name, source] of [['register', register], ['send', send], ['booking', booking], ['admin', admin]]) {
    assert.match(source, /guardEdgeRequest/, `${name} must call guardEdgeRequest`);
    assert.match(source, /x-bos-edge-proxy-secret|guardEdgeRequest/, `${name} must enforce proxy boundary`);
  }
  assert.match(booking, /OPERATION_REQUIRES_GATEWAY/);
  assert.match(booking, /executableOperations/);
  assert.match(admin, /OPERATION_REQUIRES_SERVICE_TRANSACTION/);
});
