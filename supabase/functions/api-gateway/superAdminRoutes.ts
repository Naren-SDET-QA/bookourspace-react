import {
  type BulkRoute, type SqlClient, BulkHttpError, json, jsonBody, mapError,
  normalizeJson, loadProfile, UUID,
} from './bulkShared.ts';

const AUDIT_REASON_MIN = 5;
const EMPTY_AUDIT_CHAIN = {
  chainValid: false, valid: false, chainStatus: 'empty', total: 0,
  genesisRootHash: 'GENESIS', latestChainHash: 'NO_AUDIT_RECORDS',
  message: 'No cryptographic audit records are present; chain verification is unavailable.',
};

async function requireSuper(client: SqlClient) {
  const profile = await loadProfile(client, ['admin']);
  const { rows } = await client.query<any>('select public.is_current_user_super_admin() as ok');
  if (rows[0]?.ok !== true) throw new BulkHttpError(403, 'SUPER_ADMIN_REQUIRED');
  return profile;
}

function requireReason(body: any): string {
  const reason = String(body?.reason || '').trim();
  if (reason.length < AUDIT_REASON_MIN || reason.length > 500) throw new BulkHttpError(400, 'AUDIT_REASON_REQUIRED');
  return reason;
}

async function appendMoneyAttemptAudit(
  client: SqlClient,
  action: string,
  outcome: 'succeeded' | 'rejected',
  targetId: string | null,
  reason: string,
  detail: Record<string, unknown>,
): Promise<void> {
  await client.query(
    `insert into public.super_admin_audit_events
       (actor_user_id, action, outcome, target_id, reason, detail)
     select auth.uid(), $1, $2, $3, $4, $5::jsonb
      where public.is_current_user_super_admin()`,
    [action, outcome, targetId, reason, JSON.stringify(detail)],
  );
}

async function recordRejectedMoneyAttempt(
  ctx: any,
  action: string,
  targetId: string | null,
  reason: string,
  detail: Record<string, unknown>,
): Promise<void> {
  await ctx.deps.withTransaction({ role: 'service_role', sub: ctx.auth.id }, async (client: SqlClient) => {
    await appendMoneyAttemptAudit(client, action, 'rejected', targetId, reason, detail);
  });
}

function moneyAttemptTarget(body: any): string | null {
  const value = String(body?.refundId || body?.paymentId || body?.bookingId || '').trim();
  return value && value.length <= 160 ? value : null;
}

function superError(ctx: any, error: unknown): Response {
  if (error instanceof BulkHttpError) return json(ctx, error.status, { ok: false, error: error.code });
  const raw = String((error as any)?.message || '');
  const known: Record<string, number> = {
    SUPER_ADMIN_REQUIRED: 403, ACTIVE_PROFILE_REQUIRED: 403, FORBIDDEN_ROLE: 403,
    USER_NOT_FOUND: 404, LISTING_NOT_FOUND: 404, LISTING_REVIEW_STATE_CONFLICT: 409,
    MOVIES_MODULE_DISPLAY_ONLY: 409, LISTING_ASSIGNMENT_REQUIRED: 403,
    INVALID_LISTING_PRICE: 400, INVALID_ID: 400,
  };
  const match = Object.keys(known).find((code) => raw.includes(code));
  if (match) return json(ctx, known[match], { ok: false, error: match });
  if (String((error as any)?.code) === '42501') return json(ctx, 403, { ok: false, error: 'SUPER_ADMIN_REQUIRED' });
  return mapError(ctx, error, 'PLATFORM_OPERATION_FAILED');
}

async function overview(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  try {
    const row = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await requireSuper(client);
      const { rows } = await client.query<any>(
        `select
          (select count(*)::int from public.profiles) as users_total,
          (select count(*)::int from public.profiles where account_status = 'active') as users_active,
          (select count(*)::int from public.profiles where role = 'provider') as users_providers,
          (select count(*)::int from public.profiles where role = 'admin') as users_admins,
          (select count(*)::int from public.listings) as listings_total,
          (select count(*)::int from public.listings where status = 'active') as listings_active,
          (select count(*)::int from public.listings where status = 'pending_approval') as listings_pending,
          (select count(*)::int from public.listings where status = 'archived') as listings_archived,
          (select count(*)::int from public.bookings) as bookings_total,
          (select count(*)::int from public.bookings where status = 'confirmed') as bookings_confirmed,
          (select count(*)::int from public.bookings where status = 'cancelled') as bookings_cancelled,
          (select count(*)::int from public.bookings where status = 'completed') as bookings_completed,
          (select coalesce(sum(total_paise), 0)::numeric(14,2) from public.bookings) as bookings_gross_amount,
          (select count(*)::int from public.payment_intents) as payments_intents,
          (select count(*)::int from public.payment_intents where status = 'verified') as payments_verified`,
      );
      return rows[0] || {};
    });
    return json(ctx, 200, {
      ok: true,
      generatedAt: new Date().toISOString(),
      storeAvailable: true,
      source: 'postgres',
      stats: {
        users: {
          total: Number(row.users_total || 0), active: Number(row.users_active || 0),
          providers: Number(row.users_providers || 0), admins: Number(row.users_admins || 0),
        },
        listings: {
          total: Number(row.listings_total || 0), active: Number(row.listings_active || 0),
          pending: Number(row.listings_pending || 0), archived: Number(row.listings_archived || 0),
        },
        bookings: {
          total: Number(row.bookings_total || 0), confirmed: Number(row.bookings_confirmed || 0),
          cancelled: Number(row.bookings_cancelled || 0), completed: Number(row.bookings_completed || 0),
          grossAmount: Number(row.bookings_gross_amount || 0),
        },
        locks: { seatLocks: 0, bookingLocks: 0 },
        payments: { intents: Number(row.payments_intents || 0), verified: Number(row.payments_verified || 0) },
        auditLogs: { total: 0, chainValid: false, chainStatus: 'empty' },
      },
      auditIntegrity: { ...EMPTY_AUDIT_CHAIN },
    });
  } catch (error) {
    return superError(ctx, error);
  }
}

async function userAction(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  try {
    const reason = requireReason(body);
    const userId = String(body.userId || '').trim();
    if (!UUID.test(userId)) throw new BulkHttpError(400, 'INVALID_USER_ID');
    const normalized = String(body.action || '').trim() === 'verify_kyc' ? 'verify' : String(body.action || '').trim();
    if (!['suspend', 'activate', 'verify', 'promote', 'demote'].includes(normalized)) {
      throw new BulkHttpError(400, 'UNSUPPORTED_USER_ACTION');
    }
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await requireSuper(client);
      const { rows } = await client.query<any>(
        'select * from public.manage_user_access($1::uuid, $2, $3) limit 1',
        [userId, normalized, reason],
      );
      return rows[0] || null;
    });
    if (!result) throw new BulkHttpError(404, 'USER_NOT_FOUND');
    return json(ctx, 200, {
      ok: true,
      message: `User ${userId} updated (${normalized}).`,
      user: { id: result.id, email: result.email, role: result.role, accountStatus: result.account_status, verified: result.verified },
      source: 'supabase',
    });
  } catch (error) {
    return superError(ctx, error);
  }
}

async function listingAction(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  try {
    const reason = requireReason(body);
    const listingId = String(body.listingId || '').trim();
    const action = String(body.action || '').trim();
    if (!listingId || listingId.length > 160) throw new BulkHttpError(400, 'INVALID_LISTING_ID');
    if (!['force_approve', 'archive', 'edit_pricing'].includes(action)) {
      throw new BulkHttpError(400, 'UNSUPPORTED_LISTING_ACTION');
    }
    const listing = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['admin']);
      const { rows: saRows } = await client.query<any>('select public.is_current_user_super_admin() as ok');
      const superAdmin = saRows[0]?.ok === true;
      if (superAdmin) await client.setRole('service_role', ctx.auth.id);
      const { rows } = await client.query<any>('select * from public.listings where id = $1 for update', [listingId]);
      const existing = rows[0];
      if (!existing) throw new BulkHttpError(404, 'LISTING_NOT_FOUND');
      if (!superAdmin) {
        const { rows: allowed } = await client.query<any>(
          'select public.live_edit_admin_can_edit(public.live_edit_listing_module($1,$2),$1,$3) as allowed',
          [String(existing.category_id || ''), String(existing.entity_type || ''), listingId],
        );
        if (allowed[0]?.allowed !== true) throw new BulkHttpError(403, 'LISTING_ASSIGNMENT_REQUIRED');
      }
      const nextStatus = action === 'force_approve' ? 'active' : action === 'archive' ? 'archived' : String(existing.status);
      if (action === 'force_approve' && (String(existing.entity_type || '').toLowerCase() === 'movie' ||
          /(^|[-_])(movie|movies|cinema|showtimes?)([-_]|$)/i.test(String(existing.category_id || '')))) {
        throw new BulkHttpError(409, 'MOVIES_MODULE_DISPLAY_ONLY');
      }
      if (action !== 'edit_pricing' && nextStatus !== existing.status && existing.status !== 'pending_approval' &&
          !(action === 'archive' && ['active', 'expired', 'pending_approval'].includes(String(existing.status)))) {
        throw new BulkHttpError(409, 'LISTING_REVIEW_STATE_CONFLICT');
      }
      const price = action === 'edit_pricing' ? Number(body?.patchData?.price) : Number(existing.price);
      if (!Number.isFinite(price) || price < 0 || price > 1_000_000_000) throw new BulkHttpError(400, 'INVALID_LISTING_PRICE');
      if (action !== 'edit_pricing' && nextStatus !== existing.status) {
        await client.query("select set_config('bos.review_transition', 'on', true)");
      }
      const { rows: updated } = await client.query<any>(
        `update public.listings set status = $2, price = $3, updated_at = now() where id = $1 returning id`,
        [listingId, nextStatus, price],
      );
      if (!updated[0]) throw new BulkHttpError(404, 'LISTING_NOT_FOUND');
      await client.query(
        `insert into public.live_edit_audit_events
          (actor_user_id, actor_role, module, category_id, listing_id, listing_title,
           action, changed_fields, summary, before_state, after_state, source)
         values (auth.uid(), 'super_admin',
           public.live_edit_listing_module($1, $2), $1, $3, $4,
           'listing.update', $5, $6, $7::jsonb, $8::jsonb, 'super_admin_gateway')`,
        [String(existing.category_id || ''), String(existing.entity_type || ''), listingId,
          String(existing.title || ''),
          action === 'edit_pricing' ? ['price'] : ['status', ...(action === 'edit_pricing' ? ['price'] : [])],
          `Super-admin listing action: ${action}.`,
          JSON.stringify({ status: existing.status, price: Number(existing.price), reason }),
          JSON.stringify({ status: nextStatus, price, reason })],
      );
      return { id: listingId, status: nextStatus, price, title: existing.title, categoryId: existing.category_id, entityType: existing.entity_type };
    });
    return json(ctx, 200, {
      ok: true, reason, message: `Listing ${listingId} updated (${action}).`,
      listing, source: 'postgres',
    });
  } catch (error) {
    return superError(ctx, error);
  }
}

async function paymentsAction(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  try {
    const reason = requireReason(body);
    const targetId = moneyAttemptTarget(body);
    await recordRejectedMoneyAttempt(ctx, 'payment.action.attempted', targetId, reason, {
      requestedAction: String(body?.action || '').trim(),
      result: 'MANUAL_SETTLEMENT_REQUIRES_PROVIDER_EVIDENCE',
      changed: false,
    });
    return json(ctx, 503, {
      ok: false,
      error: 'MANUAL_SETTLEMENT_REQUIRES_PROVIDER_EVIDENCE',
      message: 'Manual payment approval and direct refunds are disabled. A settlement requires provider-verified evidence and an immutable ledger; nothing was changed.',
    });
  } catch (error) {
    return superError(ctx, error);
  }
}

async function refundReconcile(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  try {
    const reason = requireReason(body);
    const refundId = String(params.refundId || '').trim();
    if (!refundId || refundId.length > 160) throw new BulkHttpError(400, 'INVALID_ID');
    await recordRejectedMoneyAttempt(ctx, 'refund.reconcile_manual.attempted', refundId, reason, {
      result: 'REFUND_PROVIDER_NOT_CONFIGURED',
      changed: false,
    });
    return json(ctx, 503, {
      ok: false,
      error: 'REFUND_PROVIDER_NOT_CONFIGURED',
      message: 'Manual refund reconciliation requires a configured payment provider and an immutable refund ledger. No refund was recorded.',
    });
  } catch (error) {
    return superError(ctx, error);
  }
}

async function adminCreateUser(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  try {
    await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['admin']);
    });
    return json(ctx, 409, {
      ok: false,
      error: 'GOOGLE_SIGNUP_REQUIRED',
      message: 'Managed user profiles are created only through verified Google sign-in.',
    });
  } catch (error) {
    return superError(ctx, error);
  }
}

export const superAdminRoutes: BulkRoute[] = [
  { method: 'GET', pattern: /^\/api\/super-admin\/overview\/?$/i, handler: overview, names: [] },
  { method: 'POST', pattern: /^\/api\/super-admin\/users\/action\/?$/i, handler: userAction, names: [] },
  { method: 'POST', pattern: /^\/api\/super-admin\/listings\/action\/?$/i, handler: listingAction, names: [] },
  { method: 'POST', pattern: /^\/api\/super-admin\/payments\/action\/?$/i, handler: paymentsAction, names: [] },
  { method: 'POST', pattern: /^\/api\/refunds\/([^/]+)\/reconcile-manual\/?$/i, handler: refundReconcile, names: ['refundId'] },
  { method: 'POST', pattern: /^\/api\/admin\/users\/?$/i, handler: adminCreateUser, names: [] },
];
