#!/usr/bin/env node
/** Disposable PostgreSQL route check for Super Admin audit persistence. */
import { spawnSync } from 'node:child_process';
import { startDisposablePostgres } from '../tests/lib/disposable-postgres.mjs';

const db = await startDisposablePostgres({ dirPrefix: 'bos-super-admin.', database: 'super_admin' });
try {
  db.psql(['-d', db.database, '-q', '-v', 'ON_ERROR_STOP=1', '-c', `
    insert into auth.users (id,email,raw_user_meta_data) values
      ('f1111111-1111-4111-8111-111111111111','super-admin@example.test','{}'::jsonb),
      ('f2222222-2222-4222-8222-222222222222','plain-admin@example.test','{}'::jsonb),
      ('f3333333-3333-4333-8333-333333333333','plain-user@example.test','{}'::jsonb)
    on conflict (id) do nothing;
    delete from public.super_admin_audit_events
      where actor_user_id in (
        'f1111111-1111-4111-8111-111111111111',
        'f2222222-2222-4222-8222-222222222222',
        'f3333333-3333-4333-8333-333333333333'
      );
    insert into public.profiles (id,email,full_name,role,account_status,is_super_admin) values
      ('f1111111-1111-4111-8111-111111111111','super-admin@example.test','Fixture Super Admin','admin','active',true),
      ('f2222222-2222-4222-8222-222222222222','plain-admin@example.test','Plain Admin','admin','active',false),
      ('f3333333-3333-4333-8333-333333333333','plain-user@example.test','Plain User','customer','active',false)
    on conflict (id) do update set
      role = excluded.role, account_status = 'active', is_super_admin = excluded.is_super_admin;
    delete from public.live_edit_audit_events where listing_id = 'p01905-listing';
    insert into public.listings (id,owner_id,title,category_id,subcategory,entity_type,price,price_unit,status,payload) values
      ('p01905-listing','f3333333-3333-4333-8333-333333333333','Audit listing','services','cleaning','service',100,'quote','pending_approval','{}'::jsonb)
    on conflict (id) do update set status = 'pending_approval', category_id = excluded.category_id,
      entity_type = excluded.entity_type, price = excluded.price;
  `]);
  const result = spawnSync('deno', [
    'test', '--allow-env', '--allow-net=127.0.0.1',
    'supabase/functions/api-gateway/super-admin-postgres.integration.test.ts',
  ], { cwd: process.cwd(), env: { ...process.env, BOS_EDGE_TEST_DATABASE_URL: db.url }, encoding: 'utf8' });
  process.stdout.write(result.stdout || '');
  process.stderr.write(result.stderr || '');
  process.exitCode = result.status ?? 1;
} finally {
  db.stop();
}
