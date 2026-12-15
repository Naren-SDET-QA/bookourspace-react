import {
  type BulkRoute, type SqlClient, BulkHttpError, json, jsonBody, mapError, googleActor, loadProfile,
  requireAdminProfile, randomTokenBase64Url, sha256Hex,
} from './bulkShared.ts';

const MODULES = new Set(['pg_hostels', 'classes', 'venues', 'services', 'hotel_stay', 'movies']);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function superGuard(ctx: any, client: SqlClient): Promise<void> {
  await loadProfile(client);
  const { rows: roleRows } = await client.query<any>(`select public.is_current_user_super_admin() as ok`);
  if (roleRows[0]?.ok !== true) throw new BulkHttpError(403, 'SUPER_ADMIN_REQUIRED');
}

async function bizList(ctx: any): Promise<Response> {
  const guard = googleActor(ctx);
  if (!guard.ok) return guard.response;
  try {
    const businesses = await ctx.deps.withTransaction({ role: 'authenticated', sub: guard.id }, async (client: SqlClient) => {
      await loadProfile(client);
      const { rows } = await client.query(
        `select b.id, b.business_ref, b.name, b.module_type, b.approval_status, b.is_enabled,
                m.role, a.enabled as module_enabled, a.approval_status as module_approval_status,
                (select count(*)::int from public.listings l where l.business_id = b.id) as listing_count
           from public.businesses b
           join public.business_members m on m.business_id = b.id and m.user_id = $1 and m.status = 'active'
           join public.business_module_access a on a.business_id = b.id and a.module_type = b.module_type
          where b.owner_user_id = $1 or m.user_id = $1
          order by b.created_at asc, b.id`,
        [guard.id],
      );
      return rows;
    });
    return json(ctx, 200, { ok: true, businesses, source: 'postgres' });
  } catch (error) {
    return mapError(ctx, error, 'BUSINESS_LIST_UNAVAILABLE');
  }
}

async function bizDetail(ctx: any, params: Record<string, string>): Promise<Response> {
  const guard = googleActor(ctx);
  if (!guard.ok) return guard.response;
  try {
    const business = await ctx.deps.withTransaction({ role: 'authenticated', sub: guard.id }, async (client: SqlClient) => {
      await loadProfile(client);
      const { rows } = await client.query(
        `select b.id, b.business_ref, b.name, b.module_type, b.approval_status, b.is_enabled,
                m.role, a.enabled as module_enabled, a.approval_status as module_approval_status
           from public.businesses b
           join public.business_members m on m.business_id = b.id and m.user_id = $1 and m.status = 'active'
           join public.business_module_access a on a.business_id = b.id and a.module_type = b.module_type
          where b.id = $2
          limit 1`,
        [guard.id, String(params.id || '')],
      );
      return rows[0] || null;
    });
    if (!business) return json(ctx, 404, { ok: false, error: 'BUSINESS_NOT_FOUND' });
    return json(ctx, 200, { ok: true, business, source: 'postgres' });
  } catch (error) {
    return mapError(ctx, error, 'BUSINESS_UNAVAILABLE');
  }
}

async function bizCreate(ctx: any): Promise<Response> {
  const guard = googleActor(ctx);
  if (!guard.ok) return guard.response;
  const body = jsonBody<any>(ctx.raw?.text || '');
  const name = String(body.name || '').trim();
  const moduleType = String(body.moduleType || '');
  if (name.length < 2 || name.length > 160) return json(ctx, 400, { ok: false, error: 'INVALID_BUSINESS_NAME' });
  if (!MODULES.has(moduleType)) return json(ctx, 400, { ok: false, error: 'INVALID_BUSINESS_MODULE' });
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const ref = `BIZ-${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
  try {
    const business = await ctx.deps.withTransaction({ role: 'authenticated', sub: guard.id }, async (client: SqlClient) => {
      await loadProfile(client);
      const { rows } = await client.query(
        `insert into public.businesses (business_ref, name, module_type, owner_user_id, approval_status, created_by, backfill_source)
         values ($1, $2, $3, $4, 'pending', $4, 'owner_created')
         returning id, business_ref, name, module_type, approval_status, is_enabled`,
        [ref, name, moduleType, guard.id],
      );
      return rows[0];
    });
    return json(ctx, 201, { ok: true, business, source: 'postgres' });
  } catch (error) {
    return mapError(ctx, error, 'BUSINESS_CREATE_FAILED');
  }
}

async function bizAdminAccess(ctx: any, params: Record<string, string>): Promise<Response> {
  const guard = googleActor(ctx);
  if (!guard.ok) return guard.response;
  const body = jsonBody<any>(ctx.raw?.text || '');
  try {
    const business = await ctx.deps.withTransaction({ role: 'authenticated', sub: guard.id }, async (client: SqlClient) => {
      await superGuard(ctx, client);
      const status = String(body.approvalStatus || '');
      if (!['pending', 'approved', 'suspended', 'revoked'].includes(status)) {
        throw new BulkHttpError(400, 'INVALID_APPROVAL_STATUS');
      }
      const enabled = Boolean(body.enabled);
      const businessId = String(params.id || '');
      await client.setRole('service_role', guard.id);
      const updated = await client.query(
        `update public.businesses
            set approval_status = $1, is_enabled = $2,
                approved_by = case when $1 = 'approved' then $3 else approved_by end,
                approved_at = case when $1 = 'approved' then coalesce(approved_at, now()) else approved_at end,
                suspended_at = case when $1 = 'suspended' then now() else suspended_at end,
                revoked_at = case when $1 = 'revoked' then now() else revoked_at end,
                updated_at = now()
          where id = $4
          returning id, business_ref, name, module_type, approval_status, is_enabled`,
        [status, enabled, guard.id, businessId],
      );
      if (!updated.rows[0]) throw new BulkHttpError(404, 'BUSINESS_NOT_FOUND');
      await client.query(
        `update public.business_module_access
            set enabled = $1, approval_status = $2,
                approved_by = case when $2 = 'approved' then $3 else approved_by end,
                approved_at = case when $2 = 'approved' then coalesce(approved_at, now()) else approved_at end,
                suspended_at = case when $2 = 'suspended' then now() else suspended_at end,
                revoked_at = case when $2 = 'revoked' then now() else revoked_at end,
                updated_at = now()
          where business_id = $4`,
        [enabled, status, guard.id, businessId],
      );
      await client.query(
        `insert into public.business_audit_events (business_id,actor_user_id,event_type,after_state,reason)
         values ($1,$2,'business.access_changed',$3::jsonb,$4)`,
        [businessId, guard.id, JSON.stringify({ approvalStatus: status, enabled }), 'Super Admin access change'],
      );
      return updated.rows[0];
    });
    return json(ctx, 200, { ok: true, business, source: 'postgres' });
  } catch (error) {
    return mapError(ctx, error, 'BUSINESS_ACCESS_UPDATE_FAILED');
  }
}

async function bizInviteCreate(ctx: any, params: Record<string, string>): Promise<Response> {
  const guard = googleActor(ctx);
  if (!guard.ok) return guard.response;
  const body = jsonBody<any>(ctx.raw?.text || '');
  const role = String(body.role || '');
  const email = String(body.email || '').trim().toLowerCase();
  if (!['manager', 'staff', 'accountant'].includes(role)) return json(ctx, 400, { ok: false, error: 'INVALID_INVITATION_ROLE' });
  if (!EMAIL.test(email)) return json(ctx, 400, { ok: false, error: 'INVALID_INVITATION_EMAIL' });
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: guard.id }, async (client: SqlClient) => {
      await loadProfile(client);
      const businessId = String(params.id || '');
      const membership = await client.query<any>(
        `select m.role from public.business_members m
           join public.businesses b on b.id = m.business_id
          where m.business_id = $1 and m.user_id = $2 and m.status = 'active'
            and b.approval_status = 'approved' and b.is_enabled = true
          limit 1`,
        [businessId, guard.id],
      );
      const actorRole = membership.rows[0]?.role;
      if (!actorRole || !['owner', 'manager'].includes(String(actorRole))) {
        throw new BulkHttpError(403, 'INVITATION_FORBIDDEN');
      }
      if (actorRole === 'manager' && role === 'manager') {
        throw new BulkHttpError(403, 'ONLY_OWNER_CAN_INVITE_MANAGER');
      }
      const issuedToken = randomTokenBase64Url(32);
      const tokenHash = await sha256Hex(issuedToken);
      const { rows } = await client.query(
        `insert into public.business_invitations (business_id, email, role, token_hash, invited_by, expires_at)
         values ($1, $2, $3, $4, $5, now() + interval '7 days')
         returning id, email, role, status, expires_at`,
        [businessId, email, role, tokenHash, guard.id],
      );
      return { invitation: rows[0], inviteToken: issuedToken };
    });
    return json(ctx, 201, { ok: true, ...result, source: 'postgres' });
  } catch (error) {
    return mapError(ctx, error, 'INVITATION_CREATE_FAILED');
  }
}

async function bizInviteAccept(ctx: any): Promise<Response> {
  const guard = googleActor(ctx);
  if (!guard.ok) return guard.response;
  const body = jsonBody<any>(ctx.raw?.text || '');
  const token = String(body.token || '');
  if (token.length < 20) return json(ctx, 400, { ok: false, error: 'INVALID_INVITATION_TOKEN' });
  const tokenHash = await sha256Hex(token);
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: guard.id }, async (client: SqlClient) => {
      await loadProfile(client);
      await client.setRole('service_role', guard.id);
      const invite = await client.query<any>(
        `select i.*, p.email as actor_email
           from public.business_invitations i
           join public.profiles p on p.id = $1::uuid
          where i.token_hash = $2 and i.status = 'pending' and i.expires_at > now()
          limit 1`,
        [guard.id, tokenHash],
      );
      const row = invite.rows[0];
      if (!row || String(row.actor_email || '').toLowerCase() !== String(row.email || '').toLowerCase()) {
        throw new BulkHttpError(404, 'INVITATION_NOT_FOUND_OR_EMAIL_MISMATCH');
      }
      await client.query(
        `insert into public.business_members (business_id, user_id, role, status, invited_by, invited_email, invited_at, accepted_at)
         values ($1, $2, $3, 'active', $4, $5, $6, now())
         on conflict (business_id, user_id) do update set role = excluded.role, status = 'active', accepted_at = now()`,
        [row.business_id, guard.id, row.role, row.invited_by, row.email, row.created_at],
      );
      await client.query(
        `update public.business_invitations set status = 'accepted', accepted_by = $1, accepted_at = now() where id = $2`,
        [guard.id, row.id],
      );
      return { businessId: row.business_id, role: row.role };
    });
    return json(ctx, 200, { ok: true, ...result, source: 'postgres' });
  } catch (error) {
    return mapError(ctx, error, 'INVITATION_ACCEPT_FAILED');
  }
}

async function bizMembers(ctx: any, params: Record<string, string>): Promise<Response> {
  const guard = googleActor(ctx);
  if (!guard.ok) return guard.response;
  try {
    const members = await ctx.deps.withTransaction({ role: 'authenticated', sub: guard.id }, async (client: SqlClient) => {
      await loadProfile(client);
      const businessId = String(params.id || '');
      const access = await client.query<any>(
        `select m.role from public.business_members m where m.business_id=$1 and m.user_id=$2 and m.status='active' limit 1`,
        [businessId, guard.id],
      );
      const role = access.rows[0]?.role;
      if (!role || !['owner', 'manager', 'accountant'].includes(String(role))) {
        throw new BulkHttpError(403, 'MEMBERS_FORBIDDEN');
      }
      const { rows } = await client.query(
        `select m.id, m.user_id, m.role, m.status, m.created_at, p.full_name, p.email
           from public.business_members m join public.profiles p on p.id=m.user_id
          where m.business_id=$1
          order by case m.role when 'owner' then 0 when 'manager' then 1 else 2 end, m.created_at`,
        [businessId],
      );
      return rows;
    });
    return json(ctx, 200, { ok: true, members, source: 'postgres' });
  } catch (error) {
    return mapError(ctx, error, 'MEMBERS_UNAVAILABLE');
  }
}

async function bizInvitations(ctx: any, params: Record<string, string>): Promise<Response> {
  const guard = googleActor(ctx);
  if (!guard.ok) return guard.response;
  try {
    const invitations = await ctx.deps.withTransaction({ role: 'authenticated', sub: guard.id }, async (client: SqlClient) => {
      await loadProfile(client);
      const businessId = String(params.id || '');
      const access = await client.query<any>(
        `select m.role from public.business_members m where m.business_id=$1 and m.user_id=$2 and m.status='active' limit 1`,
        [businessId, guard.id],
      );
      const role = access.rows[0]?.role;
      if (!role || !['owner', 'manager'].includes(String(role))) {
        throw new BulkHttpError(403, 'INVITATIONS_FORBIDDEN');
      }
      const { rows } = await client.query(
        `select id,email,role,status,expires_at,created_at from public.business_invitations
          where business_id=$1 order by created_at desc limit 100`,
        [businessId],
      );
      return rows;
    });
    return json(ctx, 200, { ok: true, invitations, source: 'postgres' });
  } catch (error) {
    return mapError(ctx, error, 'INVITATIONS_UNAVAILABLE');
  }
}

async function bizAdminList(ctx: any): Promise<Response> {
  const guard = googleActor(ctx);
  if (!guard.ok) return guard.response;
  try {
    const businesses = await ctx.deps.withTransaction({ role: 'authenticated', sub: guard.id }, async (client: SqlClient) => {
      await superGuard(ctx, client);
      await client.setRole('service_role', guard.id);
      const { rows } = await client.query(
        `select b.id,b.business_ref,b.name,b.module_type,b.approval_status,b.is_enabled,b.created_at,
                p.email as owner_email, p.full_name as owner_name,
                a.enabled as module_enabled, a.approval_status as module_approval_status,
                (select count(*)::int from public.listings l where l.business_id=b.id) as listing_count,
                (select count(*)::int from public.business_members m where m.business_id=b.id and m.status='active') as member_count
           from public.businesses b
           join public.profiles p on p.id=b.owner_user_id
           left join public.business_module_access a on a.business_id=b.id and a.module_type=b.module_type
          order by b.created_at desc limit 500`,
      );
      return rows;
    });
    return json(ctx, 200, { ok: true, businesses, source: 'postgres' });
  } catch (error) {
    return mapError(ctx, error, 'ADMIN_BUSINESSES_UNAVAILABLE');
  }
}

async function bizTransferCreate(ctx: any, params: Record<string, string>): Promise<Response> {
  const guard = googleActor(ctx);
  if (!guard.ok) return guard.response;
  const body = jsonBody<any>(ctx.raw?.text || '');
  const email = String(body.email || '').trim().toLowerCase();
  if (!EMAIL.test(email)) return json(ctx, 400, { ok: false, error: 'INVALID_TRANSFER_EMAIL' });
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: guard.id }, async (client: SqlClient) => {
      await loadProfile(client);
      const businessId = String(params.id || '');
      const owner = await client.query<any>(
        `select m.role from public.business_members m join public.businesses b on b.id=m.business_id
          where m.business_id=$1 and m.user_id=$2 and m.role='owner' and m.status='active'
            and b.approval_status='approved' and b.is_enabled=true limit 1`,
        [businessId, guard.id],
      );
      if (!owner.rows[0]) throw new BulkHttpError(403, 'OWNER_REQUIRED');
      await client.setRole('service_role', guard.id);
      const target = await client.query<any>(
        `select id,email from public.profiles where lower(email)=$1 and account_status=$2 limit 1`,
        [email, 'active'],
      );
      if (!target.rows[0]) throw new BulkHttpError(404, 'TRANSFER_TARGET_NOT_FOUND');
      if (String(target.rows[0].id) === String(guard.id)) throw new BulkHttpError(400, 'TRANSFER_TO_SELF');
      const issuedToken = randomTokenBase64Url(32);
      const tokenHash = await sha256Hex(issuedToken);
      const { rows } = await client.query(
        `insert into public.business_ownership_transfers (business_id,from_user_id,to_user_id,to_email,token_hash,created_by,expires_at)
         values ($1,$2,$3,$4,$5,$2,now()+interval '48 hours')
         returning id,status,expires_at`,
        [businessId, guard.id, target.rows[0].id, email, tokenHash],
      );
      await client.query(
        `insert into public.business_audit_events (business_id,actor_user_id,event_type,target_user_id,after_state,reason)
         values ($1,$2,'business.ownership_transfer.requested',$3,$4::jsonb,'Owner requested ownership transfer')`,
        [businessId, guard.id, target.rows[0].id, JSON.stringify({ transferId: rows[0].id, toEmail: email })],
      );
      return { transfer: rows[0], transferToken: issuedToken };
    });
    return json(ctx, 201, { ok: true, ...result, source: 'postgres' });
  } catch (error) {
    return mapError(ctx, error, 'OWNERSHIP_TRANSFER_CREATE_FAILED');
  }
}

async function bizTransferAccept(ctx: any): Promise<Response> {
  const guard = googleActor(ctx);
  if (!guard.ok) return guard.response;
  const body = jsonBody<any>(ctx.raw?.text || '');
  const token = String(body.token || '');
  if (token.length < 20) return json(ctx, 400, { ok: false, error: 'INVALID_TRANSFER_TOKEN' });
  const tokenHash = await sha256Hex(token);
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: guard.id }, async (client: SqlClient) => {
      await loadProfile(client);
      await client.setRole('service_role', guard.id);
      const { rows } = await client.query<any>(
        `select t.*, p.email as actor_email from public.business_ownership_transfers t
           join public.profiles p on p.id=$1::uuid
          where t.token_hash=$2 and t.status='pending' and t.expires_at>now() limit 1`,
        [guard.id, tokenHash],
      );
      const transfer = rows[0];
      if (!transfer || String(transfer.actor_email || '').toLowerCase() !== String(transfer.to_email || '').toLowerCase()
        || String(transfer.to_user_id) !== String(guard.id)) {
        throw new BulkHttpError(404, 'TRANSFER_NOT_FOUND_OR_EMAIL_MISMATCH');
      }
      const current = await client.query<any>(`select owner_user_id from public.businesses where id=$1 for update`, [transfer.business_id]);
      if (!current.rows[0] || String(current.rows[0].owner_user_id) !== String(transfer.from_user_id)) {
        throw new BulkHttpError(409, 'OWNERSHIP_CHANGED');
      }
      await client.query(`update public.businesses set owner_user_id=$1, updated_at=now() where id=$2`, [guard.id, transfer.business_id]);
      await client.query(
        `update public.business_members set role='manager', status='active' where business_id=$1 and user_id=$2`,
        [transfer.business_id, transfer.from_user_id],
      );
      await client.query(
        `insert into public.business_members (business_id,user_id,role,status,accepted_at)
         values ($1,$2,'owner','active',now())
         on conflict (business_id,user_id) do update set role='owner',status='active',accepted_at=now()`,
        [transfer.business_id, guard.id],
      );
      await client.query(`update public.business_ownership_transfers set status='accepted',accepted_at=now() where id=$1`, [transfer.id]);
      await client.query(
        `insert into public.business_audit_events (business_id,actor_user_id,event_type,target_user_id,after_state,reason)
         values ($1,$2,'business.ownership_transfer.accepted',$2,$3::jsonb,'Recipient accepted ownership transfer')`,
        [transfer.business_id, guard.id, JSON.stringify({ transferId: transfer.id, fromUserId: transfer.from_user_id })],
      );
      return { businessId: transfer.business_id };
    });
    return json(ctx, 200, { ok: true, ...result, source: 'postgres' });
  } catch (error) {
    return mapError(ctx, error, 'OWNERSHIP_TRANSFER_ACCEPT_FAILED');
  }
}

export const businessRoutes: BulkRoute[] = [
  { method: 'GET', pattern: /^\/api\/businesses\/?$/i, handler: bizList, names: [] },
  { method: 'POST', pattern: /^\/api\/businesses\/?$/i, handler: bizCreate, names: [] },
  { method: 'GET', pattern: /^\/api\/businesses\/([^/]+)\/?$/i, handler: bizDetail, names: ['id'] },
  { method: 'PATCH', pattern: /^\/api\/admin\/businesses\/([^/]+)\/access\/?$/i, handler: bizAdminAccess, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/businesses\/([^/]+)\/invitations\/?$/i, handler: bizInviteCreate, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/business-invitations\/accept\/?$/i, handler: bizInviteAccept, names: [] },
  { method: 'GET', pattern: /^\/api\/businesses\/([^/]+)\/members\/?$/i, handler: bizMembers, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/businesses\/([^/]+)\/invitations\/?$/i, handler: bizInvitations, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/admin\/businesses\/?$/i, handler: bizAdminList, names: [] },
  { method: 'POST', pattern: /^\/api\/businesses\/([^/]+)\/ownership-transfer\/?$/i, handler: bizTransferCreate, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/business-ownership-transfers\/accept\/?$/i, handler: bizTransferAccept, names: [] },
];
