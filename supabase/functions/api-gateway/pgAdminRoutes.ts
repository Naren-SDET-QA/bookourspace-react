import {
  type BulkRoute, type SqlClient, BulkHttpError, json, jsonBody, mapError, normalizeJson,
  loadProfile, requireAdminProfile, UUID,
} from './bulkShared.ts';

function pgTaxPercent(env: any): number {
  const raw = Number(env?.BOS_PG_TAX_PERCENT);
  return Number.isFinite(raw) && raw >= 0 && raw <= 100 ? Math.round(raw * 100) / 100 : 0;
}

async function pgRpc(client: SqlClient, sql: string, params: unknown[]): Promise<any> {
  const { rows } = await client.query<any>(sql, params);
  return normalizeJson<any>(rows[0]?.result) || {};
}

async function pgOpenDispute(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'AUTH_REQUIRED' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  const bookingId = String(params.id || '');
  const reason = String(body.reason || '').trim();
  if (reason.length < 10 || reason.length > 2000) return json(ctx, 400, { ok: false, error: 'INVALID_DISPUTE_REASON' });
  if (!bookingId || bookingId.length > 160) return json(ctx, 400, { ok: false, error: 'INVALID_BOOKING_ID' });
  const amount = body.amountInDisputePaise == null || body.amountInDisputePaise === '' ? null : Number(body.amountInDisputePaise);
  if (amount != null && (!Number.isInteger(amount) || amount < 0)) return json(ctx, 400, { ok: false, error: 'INVALID_DISPUTE_AMOUNT' });
  try {
    const dispute = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['customer', 'provider', 'admin']);
      return pgRpc(client, 'select public.pg_open_dispute($1,$2,$3,$4::jsonb,$5) as result', [
        bookingId, String(body.category || ''), reason, JSON.stringify(body.evidence || []), amount,
      ]);
    });
    return json(ctx, 201, { ok: true, dispute, source: 'postgres' });
  } catch (error) {
    return mapError(ctx, error, 'PG_ADMIN_OPERATION_FAILED');
  }
}

async function pgListDisputes(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'AUTH_REQUIRED' });
  const bookingId = String(params.id || '');
  if (!bookingId || bookingId.length > 160) return json(ctx, 400, { ok: false, error: 'INVALID_BOOKING_ID' });
  try {
    const disputes = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['customer', 'provider', 'admin']);
      const { rows } = await client.query(
        `select d.id, d.booking_id as "bookingId", d.category, d.reason, d.evidence,
                d."amount_in_dispute_paise" as "amountInDisputePaise", d.status, d.resolution,
                d."refund_approved_paise" as "refundApprovedPaise", d."opener_role" as "openerRole",
                d."resolved_at" as "resolvedAt", d."created_at" as "createdAt"
           from public.pg_booking_disputes d
          where d.booking_id = $1
          order by d.created_at desc`,
        [bookingId],
      );
      return rows;
    });
    return json(ctx, 200, { ok: true, disputes, source: 'postgres' });
  } catch (error) {
    return mapError(ctx, error, 'PG_ADMIN_OPERATION_FAILED');
  }
}

async function pgReviewDispute(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'AUTH_REQUIRED' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  const disputeId = String(params.id || '');
  const note = String(body.note || '').trim();
  if (!UUID.test(disputeId)) return json(ctx, 400, { ok: false, error: 'INVALID_DISPUTE_ID' });
  if (note.length < 5 || note.length > 2000) return json(ctx, 400, { ok: false, error: 'INVALID_DISPUTE_NOTE' });
  try {
    const dispute = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await requireAdminProfile(client);
      return pgRpc(client, 'select public.pg_review_dispute($1::uuid,$2) as result', [disputeId, note]);
    });
    return json(ctx, 200, { ok: true, dispute, source: 'postgres' });
  } catch (error) {
    return mapError(ctx, error, 'PG_ADMIN_OPERATION_FAILED');
  }
}

async function pgResolveDispute(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'AUTH_REQUIRED' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  const disputeId = String(params.id || '');
  const resolution = String(body.resolution || '').trim();
  if (!UUID.test(disputeId)) return json(ctx, 400, { ok: false, error: 'INVALID_DISPUTE_ID' });
  if (resolution.length < 10 || resolution.length > 2000) return json(ctx, 400, { ok: false, error: 'INVALID_DISPUTE_RESOLUTION' });
  const refundPaise = body.refundPaise == null ? null : Number(body.refundPaise);
  if (refundPaise != null && (!Number.isInteger(refundPaise) || refundPaise < 0)) {
    return json(ctx, 400, { ok: false, error: 'INVALID_REFUND_AMOUNT' });
  }
  try {
    const dispute = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await requireAdminProfile(client);
      if (refundPaise != null && refundPaise > 0) await requireAdminProfile(client, true);
      return pgRpc(client, 'select public.pg_resolve_dispute($1::uuid,$2,$3,$4) as result', [disputeId, resolution, refundPaise, Boolean(body.reject)]);
    });
    return json(ctx, 200, { ok: true, dispute, source: 'postgres' });
  } catch (error) {
    return mapError(ctx, error, 'PG_ADMIN_OPERATION_FAILED');
  }
}

async function pgSubmitClaim(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'AUTH_REQUIRED' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  const bookingId = String(params.id || '');
  const reference = String(body.reference || '').trim();
  const amount = Number(body.amountPaise);
  if (!bookingId || bookingId.length > 160) return json(ctx, 400, { ok: false, error: 'INVALID_BOOKING_ID' });
  if (reference.length < 4 || reference.length > 120) return json(ctx, 400, { ok: false, error: 'INVALID_CLAIM_REFERENCE' });
  if (!Number.isInteger(amount) || amount <= 0) return json(ctx, 400, { ok: false, error: 'INVALID_CLAIM_AMOUNT' });
  try {
    const claim = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['provider', 'admin']);
      return pgRpc(client, 'select public.pg_submit_payment_claim($1,$2,$3,$4,$5,$6::jsonb) as result', [
        bookingId, String(body.method || ''), reference, String(body.note || ''), amount, JSON.stringify(body.evidence || []),
      ]);
    });
    return json(ctx, 201, { ok: true, claim, source: 'postgres' });
  } catch (error) {
    return mapError(ctx, error, 'PG_ADMIN_OPERATION_FAILED');
  }
}

async function pgListClaims(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'AUTH_REQUIRED' });
  const bookingId = String(params.id || '');
  if (!bookingId || bookingId.length > 160) return json(ctx, 400, { ok: false, error: 'INVALID_BOOKING_ID' });
  try {
    const claims = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['customer', 'provider', 'admin']);
      const { rows } = await client.query(
        `select c.id, c.booking_id as "bookingId", c.method, c.reference, c.note,
                c."amount_paise" as "amountPaise", c.evidence, c.status, c."decision_note" as "decisionNote",
                c."decided_at" as "decidedAt", c."created_at" as "createdAt"
           from public.pg_payment_claims c
          where c.booking_id = $1
          order by c.created_at desc`,
        [bookingId],
      );
      return rows;
    });
    return json(ctx, 200, { ok: true, claims, source: 'postgres' });
  } catch (error) {
    return mapError(ctx, error, 'PG_ADMIN_OPERATION_FAILED');
  }
}

async function pgDecideClaim(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'AUTH_REQUIRED' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  const claimId = String(params.id || '');
  const note = String(body.note || '').trim();
  if (!UUID.test(claimId)) return json(ctx, 400, { ok: false, error: 'INVALID_CLAIM_ID' });
  if (note.length < 5 || note.length > 1000) return json(ctx, 400, { ok: false, error: 'INVALID_CLAIM_DECISION_NOTE' });
  try {
    const claim = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await requireAdminProfile(client, true);
      return pgRpc(client, 'select public.pg_decide_payment_claim($1::uuid,$2,$3) as result', [claimId, String(body.decision || ''), note]);
    });
    return json(ctx, 200, { ok: true, claim, source: 'postgres' });
  } catch (error) {
    return mapError(ctx, error, 'PG_ADMIN_OPERATION_FAILED');
  }
}

async function pgIssueInvoice(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'AUTH_REQUIRED' });
  const bookingId = String(params.id || '');
  if (!bookingId || bookingId.length > 160) return json(ctx, 400, { ok: false, error: 'INVALID_BOOKING_ID' });
  const kind = String(ctx.url?.searchParams?.get('kind') || 'booking_invoice');
  try {
    const invoice = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['customer', 'provider', 'admin']);
      return pgRpc(client, 'select public.pg_issue_invoice($1,$2,$3::numeric) as result', [bookingId, kind, 0]);
    });
    return json(ctx, 200, { ok: true, invoice, taxPercent: pgTaxPercent(ctx.env), source: 'postgres' });
  } catch (error) {
    return mapError(ctx, error, 'PG_ADMIN_OPERATION_FAILED');
  }
}

async function pgListInvoices(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'AUTH_REQUIRED' });
  const bookingId = String(params.id || '');
  if (!bookingId || bookingId.length > 160) return json(ctx, 400, { ok: false, error: 'INVALID_BOOKING_ID' });
  try {
    const invoices = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['customer', 'provider', 'admin']);
      const { rows } = await client.query(
        `select i.invoice_number as "invoiceNumber", i.booking_id as "bookingId", i.kind, i.status,
                i."listing_title" as "listingTitle", i.currency, i."rent_paise" as "rentPaise",
                i."deposit_paise" as "depositPaise", i."tax_paise" as "taxPaise",
                i."tax_percent" as "taxPercent", i."tax_applied" as "taxApplied",
                i."total_paise" as "totalPaise", i."provider_paid_paise" as "providerPaidPaise",
                i."offline_collected_paise" as "offlineCollectedPaise", i."refund_paise" as "refundPaise",
                i.provider, i."provider_payment_id" as "providerPaymentId", i."issued_at" as "issuedAt"
           from public.pg_invoices i
          where i.booking_id = $1
          order by i.issued_at desc`,
        [bookingId],
      );
      return rows;
    });
    return json(ctx, 200, { ok: true, invoices, taxPercent: pgTaxPercent(ctx.env), source: 'postgres' });
  } catch (error) {
    return mapError(ctx, error, 'PG_ADMIN_OPERATION_FAILED');
  }
}

export const pgAdminRoutes: BulkRoute[] = [
  { method: 'POST', pattern: /^\/api\/pg\/bookings\/([^/]+)\/disputes\/?$/i, handler: pgOpenDispute, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/pg\/bookings\/([^/]+)\/disputes\/?$/i, handler: pgListDisputes, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/admin\/pg\/disputes\/([^/]+)\/review\/?$/i, handler: pgReviewDispute, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/admin\/pg\/disputes\/([^/]+)\/resolve\/?$/i, handler: pgResolveDispute, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/provider\/pg\/bookings\/([^/]+)\/payment-claim\/?$/i, handler: pgSubmitClaim, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/pg\/bookings\/([^/]+)\/claims\/?$/i, handler: pgListClaims, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/admin\/pg\/claims\/([^/]+)\/decision\/?$/i, handler: pgDecideClaim, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/pg\/bookings\/([^/]+)\/invoice\/?$/i, handler: pgIssueInvoice, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/pg\/bookings\/([^/]+)\/invoices\/?$/i, handler: pgListInvoices, names: ['id'] },
];
