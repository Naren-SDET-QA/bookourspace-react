#!/usr/bin/env node
/** Disposable PostgreSQL route check for Google provider registration. */
import { spawnSync } from 'node:child_process';
import { startDisposablePostgres } from '../tests/lib/disposable-postgres.mjs';

const db = await startDisposablePostgres({ dirPrefix: 'bos-provider-registration.', database: 'provider_registration' });
try {
  db.psql(['-d', db.database, '-q', '-v', 'ON_ERROR_STOP=1', '-c', `
    insert into auth.users (id,email,raw_user_meta_data) values
      ('e1111111-1111-4111-8111-111111111111','google-provider@example.test',
       '{"full_name":"Google Provider","avatar_url":"https://example.test/avatar.png","provider_id":"spoofed-user-metadata-id","sub":"spoofed-sub"}'::jsonb),
      ('e2222222-2222-4222-8222-222222222222','phone-provider@example.test',
       '{"full_name":"Spoofed Phone User","provider":"google","provider_id":"spoofed-google-id"}'::jsonb),
      ('e3333333-3333-4333-8333-333333333333','registration-admin@example.test',
       '{"full_name":"Registration Admin"}'::jsonb)
    on conflict (id) do update set
      email = excluded.email,
      raw_user_meta_data = excluded.raw_user_meta_data;
    insert into public.profiles (id,email,full_name,role,account_status,is_super_admin) values
      ('e3333333-3333-4333-8333-333333333333','registration-admin@example.test','Registration Admin','admin','active',true)
    on conflict (id) do update set
      email = excluded.email, role = excluded.role, account_status = 'active', is_super_admin = true;
    delete from public.provider_registration_requests
      where user_id in ('e1111111-1111-4111-8111-111111111111','e2222222-2222-4222-8222-222222222222');
    update public.profiles set google_sub = null, role = 'customer', account_status = 'active'
      where id in ('e1111111-1111-4111-8111-111111111111','e2222222-2222-4222-8222-222222222222');
  `]);
  const result = spawnSync('deno', [
    'test', '--allow-env', '--allow-net=127.0.0.1',
    'supabase/functions/api-gateway/provider-registration-postgres.integration.test.ts',
  ], { cwd: process.cwd(), env: { ...process.env, BOS_EDGE_TEST_DATABASE_URL: db.url }, encoding: 'utf8' });
  process.stdout.write(result.stdout || '');
  process.stderr.write(result.stderr || '');
  process.exitCode = result.status ?? 1;
} finally {
  db.stop();
}
