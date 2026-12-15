#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { startDisposablePostgres } from '../tests/lib/disposable-postgres.mjs';

const db = await startDisposablePostgres({ dirPrefix: 'bos-p023-edge.', database: 'p023_edge' });
try {
  db.psql(['-d', db.database, '-q', '-v', 'ON_ERROR_STOP=1', '-c', `
    insert into auth.users (id,email,raw_user_meta_data) values
      ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','provider-a@example.test','{}'::jsonb),
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','provider-b@example.test','{}'::jsonb),
      ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','admin@example.test','{}'::jsonb)
    on conflict (id) do nothing;
    insert into public.profiles (id,email,full_name,role,account_status,is_super_admin) values
      ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','provider-a@example.test','Provider A','provider','active',false),
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','provider-b@example.test','Provider B','provider','active',false),
      ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','admin@example.test','Fixture Admin','admin','active',true)
    on conflict (id) do update set role=excluded.role, account_status='active', is_super_admin=excluded.is_super_admin;
    insert into public.listings (id,owner_id,title,category_id,subcategory,entity_type,price,price_unit,status,payload) values
      ('p023-a','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','A listing','services','cleaning','service',100,'quote','active','{"email":"leak@example.test","images":["storage://bos-public-media/ok/a.jpg"]}'::jsonb),
      ('p023-b','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','B listing','services','cleaning','service',100,'quote','active','{}'::jsonb)
    on conflict (id) do nothing;
    insert into public.media_assets
      (owner_id,module_key,parent_type,parent_id,bucket_id,object_path,media_kind,media_format,privacy,file_size_bytes,processing_status)
      values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','services','provider_listing','p023-a','bos-public-media','ok/a.jpg','image','jpeg','public',1024,'ready')
    on conflict (bucket_id, object_path) do update set
      owner_id = excluded.owner_id, module_key = excluded.module_key,
      parent_type = excluded.parent_type, parent_id = excluded.parent_id,
      privacy = excluded.privacy, processing_status = excluded.processing_status;
    insert into public.live_edit_admin_assignments(admin_user_id,module_id,category_id,listing_id,assigned_by)
      values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','services','services','p023-a','cccccccc-cccc-4ccc-8ccc-cccccccccccc')
    on conflict do nothing;
  `]);
  const result = spawnSync('deno', [
    'test', '--allow-env', '--allow-net=127.0.0.1',
    'supabase/functions/api-gateway/p023-edge-postgres.integration.test.ts',
  ], { cwd: process.cwd(), env: { ...process.env, BOS_EDGE_TEST_DATABASE_URL: db.url }, encoding: 'utf8' });
  process.stdout.write(result.stdout || '');
  process.stderr.write(result.stderr || '');
  process.exitCode = result.status ?? 1;
} finally {
  db.stop();
}
