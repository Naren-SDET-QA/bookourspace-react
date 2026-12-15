import {
  type BulkRoute, type SqlClient, BulkHttpError, json, jsonBody, mapError, loadProfile, normalizeJson,
} from './bulkShared.ts';

const ACTIONS = new Set(['approve', 'reject', 'request_changes', 'suspend', 'reactivate']);

async function stayAdminListings(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'AUTH_REQUIRED' });
  const status = String(ctx.url?.searchParams?.get('status') || '').trim();
  try {
    const listings = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['admin']);
      await client.setRole('service_role', ctx.auth.id);
      let extra = '';
      if (status === 'queue') {
        extra = `and (
          coalesce(l.payload->>'stayLifecycle','draft') in ('submitted','changes_requested')
          or l.status = 'pending_approval'
        )`;
      } else if (status === 'suspended') {
        extra = `and (coalesce(l.payload->>'stayLifecycle','') = 'suspended' or l.status = 'expired')`;
      } else if (status === 'active') {
        extra = `and l.status = 'active'`;
      }
      const { rows } = await client.query(
        `select l.id as listing_id, l.title, l.status, l.payload, l.owner_id, l.updated_at, l.is_verified,
                p.id as property_id, p.name, p.city, p.area, p.property_type, p.is_active, p.base_price_paise,
                owner.full_name as owner_name, owner.email as owner_email, owner.role as owner_role
           from public.listings l
           join public.stay_properties p on p.listing_id = l.id
           left join public.profiles owner on owner.id = l.owner_id
          where public.live_edit_listing_module(l.category_id, l.entity_type) = 'hotel_stay'
            ${extra}
          order by
            case coalesce(l.payload->>'stayLifecycle','')
              when 'submitted' then 0
              when 'changes_requested' then 1
              when 'draft' then 2
              when 'suspended' then 3
              else 4
            end,
            l.updated_at desc
          limit 200`,
      );
      return rows;
    });
    return json(ctx, 200, { ok: true, listings }, { 'cache-control': 'no-store' });
  } catch (error) {
    return mapError(ctx, error, 'STAY_ADMIN_REQUEST_FAILED');
  }
}

async function stayAdminAudit(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'AUTH_REQUIRED' });
  const listingId = String(params.listingId || '').trim();
  try {
    const events = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['admin']);
      await client.setRole('service_role', ctx.auth.id);
      const { rows } = await client.query(
        `select id, action, reason, actor_user_id, actor_role, from_status, to_status,
                from_lifecycle, to_lifecycle, payload, created_at
           from public.stay_listing_review_events
          where listing_id = $1
          order by created_at desc
          limit 100`,
        [listingId],
      );
      return rows;
    });
    return json(ctx, 200, { ok: true, listingId, events }, { 'cache-control': 'no-store' });
  } catch (error) {
    return mapError(ctx, error, 'STAY_ADMIN_REQUEST_FAILED');
  }
}

async function stayAdminReview(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'AUTH_REQUIRED' });
  const listingId = String(params.listingId || '').trim();
  const body = jsonBody<any>(ctx.raw?.text || '');
  const action = String(body.action || '').trim();
  const reason = String(body.reason || '').trim();
  const demo = body.demo;
  if (!ACTIONS.has(action)) return json(ctx, 400, { ok: false, error: 'INVALID_REVIEW_ACTION' });
  if (['reject', 'request_changes', 'suspend'].includes(action) && reason.length < 8) {
    return json(ctx, 400, { ok: false, error: 'REVIEW_REASON_REQUIRED' });
  }
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['admin']);
      const { rows: superRows } = await client.query<any>('select public.is_current_user_super_admin() as ok');
      if (superRows[0]?.ok !== true) throw new BulkHttpError(403, 'SUPER_ADMIN_REQUIRED');
      const actorId = ctx.auth.id;
      await client.setRole('service_role', actorId);
      const found = await client.query<any>(
        `select l.id, l.owner_id, l.status, l.payload, l.category_id, l.entity_type
           from public.listings l where l.id = $1 for update`,
        [listingId],
      );
      const listing = found.rows[0];
      if (!listing) throw new BulkHttpError(404, 'STAY_LISTING_NOT_FOUND');
      if (String(listing.owner_id) === String(actorId)) throw new BulkHttpError(403, 'STAY_SELF_APPROVAL_FORBIDDEN');
      const listingPayload = normalizeJson<Record<string, any>>(listing.payload) || {};
      const life = String(listingPayload.stayLifecycle || 'draft');
      let nextStatus = listing.status;
      let nextLife = life;
      let active = false;
      if (action === 'approve') {
        if (!['submitted', 'changes_requested', 'pending_approval'].includes(life) && listing.status !== 'pending_approval') {
          throw new BulkHttpError(409, 'STAY_NOT_SUBMITTABLE');
        }
        nextStatus = 'active'; nextLife = 'approved'; active = true;
      } else if (action === 'reject') {
        nextStatus = 'rejected'; nextLife = 'rejected';
      } else if (action === 'request_changes') {
        nextStatus = 'pending_approval'; nextLife = 'changes_requested';
      } else if (action === 'suspend') {
        nextStatus = 'expired'; nextLife = 'suspended';
      } else if (action === 'reactivate') {
        if (life !== 'suspended' && listing.status !== 'expired') {
          throw new BulkHttpError(409, 'STAY_NOT_SUSPENDED');
        }
        nextStatus = 'active'; nextLife = 'approved'; active = true;
      }
      const nextDemo = typeof demo === 'boolean' ? demo : listingPayload.demo === true;
      const nextPayload = {
        ...listingPayload,
        stayLifecycle: nextLife,
        demo: nextDemo,
        review: { action, reason, at: new Date().toISOString(), by: actorId },
      };
      const publish = action === 'approve' || action === 'reactivate';
      await client.query("select set_config('request.jwt.claim.sub', $1, true)", [actorId]);
      await client.query("select set_config('bos.review_transition', 'on', true)");
      await client.query("select set_config('bos.stay_lifecycle_transition', 'on', true)");
      await client.query(
        `update public.listings
            set status = $2,
                payload = $3::jsonb,
                is_verified = $4,
                verified_at = case when $4 then now() else verified_at end,
                verified_by = case when $4 then $5::uuid else verified_by end,
                updated_at = now()
          where id = $1`,
        [listingId, nextStatus, JSON.stringify(nextPayload), publish, actorId],
      );
      await client.query(
        `update public.stay_properties set is_active = $2, updated_at = now() where listing_id = $1`,
        [listingId, active],
      );
      if (publish) {
        await client.query(
          `update public.profiles
              set role = case when role = 'customer' then 'provider' else role end,
                  verified = true,
                  updated_at = now()
            where id = $1 and account_status = 'active'`,
          [listing.owner_id],
        );
      }
      if (action === 'approve') {
        await client.query(
          `update public.provider_registration_requests
              set status = 'approved', reviewed_by = $2, reviewed_at = now(),
                  review_note = nullif($3, ''), updated_at = now()
            where user_id = $1 and provider_type = 'hotel_stay' and status = 'pending'`,
          [listing.owner_id, actorId, reason],
        );
      }
      await client.query(
        `insert into public.stay_listing_review_events
           (listing_id, action, reason, actor_user_id, actor_role, from_status, to_status, from_lifecycle, to_lifecycle, payload)
         values ($1,$2,$3,$4,'admin',$5,$6,$7,$8,'{}'::jsonb)`,
        [listingId, action, reason || null, actorId, listing.status, nextStatus, life, nextLife],
      );
      return {
        listingId, action, status: nextStatus, stayLifecycle: nextLife, propertyActive: active, ownerId: listing.owner_id,
      };
    });
    return json(ctx, 200, { ok: true, ...result });
  } catch (error) {
    return mapError(ctx, error, 'STAY_ADMIN_REQUEST_FAILED');
  }
}

export const stayAdminRoutes: BulkRoute[] = [
  { method: 'GET', pattern: /^\/api\/stays\/admin\/listings\/?$/i, handler: stayAdminListings, names: [] },
  { method: 'GET', pattern: /^\/api\/stays\/admin\/listings\/([^/]+)\/audit\/?$/i, handler: stayAdminAudit, names: ['listingId'] },
  { method: 'POST', pattern: /^\/api\/stays\/admin\/listings\/([^/]+)\/review\/?$/i, handler: stayAdminReview, names: ['listingId'] },
];
