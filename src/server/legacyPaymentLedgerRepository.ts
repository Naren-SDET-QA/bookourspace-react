import { type Pool, type PoolClient } from 'pg';
import { assertPostgresConnectionTarget } from './persistencePolicy';
import { getSharedPostgresPool } from './postgresPool';

/**
 * Server-side repository for the local-only legacy payment ledger migration
 * (`20261214130000_legacy_payment_ledger_rpc.sql`).
 *
 * The ledger is additive and service-role only. It preserves the legacy JSON
 * store as a compatibility projection until the owner approves a separate
 * backfill/cutover. Every mutation goes through the reviewed RPCs; this class
 * never writes ledger tables directly.
 */

const LEDGER_ERROR_STATUS: Record<string, number> = {
  INVALID_LEGACY_PAYMENT_BOOKING: 400,
  INVALID_LEGACY_PAYMENT_AMOUNT: 400,
  INVALID_LEGACY_PAYMENT_INTENT: 400,
  INVALID_LEGACY_PAYMENT_PURPOSE: 400,
  INVALID_PROVIDER_EVENT: 400,
  INVALID_PROVIDER_EVENT_TYPE: 400,
  PAYMENT_CURRENCY_MISMATCH: 400,
  PAYMENT_AMOUNT_MISMATCH: 400,
  REFUND_EXCEEDS_PAYMENT: 400,
  INVALID_UTR_FORMAT: 400,
  LEGACY_STATUS_REQUIRES_PROVIDER_EVENT: 400,
  LEGACY_PAYMENT_BOOKING_CONFLICT: 409,
  LEGACY_PAYMENT_INTENT_CONFLICT: 409,
  LEGACY_PROVIDER_ORDER_CONFLICT: 409,
  PAYMENT_BINDING_MISMATCH: 409,
  PAYMENT_INTENT_ALREADY_SETTLED: 409,
  PAYMENT_INTENT_NOT_SETTLEABLE: 409,
  DUPLICATE_RAZORPAY_PAYMENT_REPLAY: 409,
  CROSS_BOOKING_SETTLEMENT: 409,
  INTENT_NOT_BOUND_TO_BOOKING: 409,
  PAYMENT_NOT_VERIFIED: 409,
  REFUND_ALREADY_PROCESSED: 409,
  DUPLICATE_UTR_REPLAY: 409,
  VERIFIED_UTR_IMMUTABLE: 409,
  UNTRUSTED_LEGACY_VERIFICATION: 409,
  RAZORPAY_ORDER_NOT_FOUND: 404,
  RAZORPAY_PAYMENT_NOT_FOUND: 404,
  PAYMENT_INTENT_NOT_FOUND: 404,
};

export class LegacyPaymentLedgerError extends Error {
  constructor(public code: string, public httpStatus: number, message = code) {
    super(message || code);
    this.name = 'LegacyPaymentLedgerError';
  }
}

export interface LegacyPaymentBookingRecord {
  bookingId: string;
  ownerUserId: string;
  totalAmountPaise: number;
  currency: string;
  paymentStatus: string;
  paymentReference: string | null;
  refundPaise: number | null;
}

export interface LegacyPaymentIntentRecord {
  intentId: string;
  ownerUserId: string;
  bookingId: string | null;
  amountPaise: number;
  currency: string;
  purpose: string;
  provider: string;
  providerOrderId: string | null;
  providerPaymentId: string | null;
  status: string;
  settlementSource: string | null;
  utrNumber: string | null;
  refundPaise: number | null;
  verifiedAt: string | null;
}

export interface LegacyPaymentEventRecord {
  ok: boolean;
  replayed: boolean;
  eventId: string;
  eventType: string;
  intentId: string;
  bookingId: string | null;
  status: string;
  bookingPaymentStatus: string | null;
  outcome: string;
  refundPaise: number | null;
  auditId: number | null;
}

export interface LegacyPaymentUtrResult {
  ok: boolean;
  replayed: boolean;
  verified: boolean;
  status: string;
  intentId: string;
  utrNumber: string;
  amount?: number;
  message?: string;
}

export interface LegacyPaymentLedgerEventInput {
  eventId: string;
  eventType: string;
  provider?: string;
  providerOrderId?: string | null;
  providerPaymentId?: string | null;
  amountPaise: number | null | undefined;
  currency?: string;
  payloadSha256: string;
}

export interface LegacyPaymentLedgerOrderInput {
  bookingId: string;
  ownerUserId: string;
  amountPaise: number;
  currency?: string;
  intentId: string;
  purpose?: string;
  provider?: string;
  providerOrderId: string;
  merchantVpa?: string | null;
  planOrListing?: string | null;
}

function iso(value: unknown): string | null {
  return value instanceof Date ? value.toISOString() : value ? String(value) : null;
}

function mapLedgerError(error: unknown): unknown {
  if (error instanceof LegacyPaymentLedgerError) return error;
  const message = error instanceof Error ? error.message : String(error);
  const code = Object.keys(LEDGER_ERROR_STATUS).find((candidate) => message.includes(candidate));
  if (!code) return error;
  return new LegacyPaymentLedgerError(code, LEDGER_ERROR_STATUS[code]);
}

export class LegacyPaymentLedgerRepository {
  private readonly pool: Pool;

  constructor(connectionString: string, environment: NodeJS.ProcessEnv = process.env) {
    assertPostgresConnectionTarget(connectionString, environment);
    this.pool = getSharedPostgresPool(connectionString, environment);
  }

  static fromEnvironment(environment: NodeJS.ProcessEnv = process.env): LegacyPaymentLedgerRepository | null {
    const connectionString = String(environment.BOS_LISTINGS_DATABASE_URL || '').trim();
    if (!connectionString) return null;
    assertPostgresConnectionTarget(connectionString, environment);
    return new LegacyPaymentLedgerRepository(connectionString, environment);
  }

  async verifyConnection(): Promise<void> {
    await this.pool.query('select 1');
  }

  private async serviceTransaction<T>(operation: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('begin');
      await client.query('set local role service_role');
      await client.query("select set_config('request.jwt.claim.sub', '', true)");
      await client.query("select set_config('request.jwt.claim.role', 'service_role', true)");
      await client.query("select set_config('request.jwt.claims', '{\"role\":\"service_role\"}', true)");
      const result = await operation(client);
      await client.query('commit');
      return result;
    } catch (error) {
      try { await client.query('rollback'); } catch { /* preserve */ }
      throw mapLedgerError(error);
    } finally {
      client.release();
    }
  }

  private async call(client: PoolClient, sql: string, params: unknown[]): Promise<any> {
    const { rows } = await client.query(sql, params);
    const value = rows[0]?.result;
    return typeof value === 'string' ? JSON.parse(value) : (value || {});
  }

  async getIntent(intentId: string): Promise<LegacyPaymentIntentRecord | null> {
    return this.serviceTransaction(async (client) => {
      const { rows } = await client.query(
        `select intent_id, owner_user_id, booking_id, amount_paise, currency, purpose, provider,
                provider_order_id, provider_payment_id, status, settlement_source, utr_number,
                refund_paise, verified_at
           from public.legacy_payment_intents where intent_id = $1 limit 1`,
        [intentId],
      );
      const row = rows[0];
      if (!row) return null;
      return {
        intentId: String(row.intent_id),
        ownerUserId: String(row.owner_user_id),
        bookingId: row.booking_id ? String(row.booking_id) : null,
        amountPaise: Number(row.amount_paise),
        currency: String(row.currency),
        purpose: String(row.purpose),
        provider: String(row.provider),
        providerOrderId: row.provider_order_id ? String(row.provider_order_id) : null,
        providerPaymentId: row.provider_payment_id ? String(row.provider_payment_id) : null,
        status: String(row.status),
        settlementSource: row.settlement_source ? String(row.settlement_source) : null,
        utrNumber: row.utr_number ? String(row.utr_number) : null,
        refundPaise: row.refund_paise === null || row.refund_paise === undefined ? null : Number(row.refund_paise),
        verifiedAt: iso(row.verified_at),
      };
    });
  }

  async getBooking(bookingId: string): Promise<LegacyPaymentBookingRecord | null> {
    return this.serviceTransaction(async (client) => {
      const { rows } = await client.query(
        `select booking_id, owner_user_id, total_amount_paise, currency, payment_status,
                payment_reference, refund_paise
           from public.legacy_payment_bookings where booking_id = $1 limit 1`,
        [bookingId],
      );
      const row = rows[0];
      if (!row) return null;
      return {
        bookingId: String(row.booking_id),
        ownerUserId: String(row.owner_user_id),
        totalAmountPaise: Number(row.total_amount_paise),
        currency: String(row.currency),
        paymentStatus: String(row.payment_status),
        paymentReference: row.payment_reference ? String(row.payment_reference) : null,
        refundPaise: row.refund_paise === null || row.refund_paise === undefined ? null : Number(row.refund_paise),
      };
    });
  }

  async ensureOrderIntent(input: LegacyPaymentLedgerOrderInput): Promise<{ bookingReplayed: boolean; intentReplayed: boolean }> {
    return this.serviceTransaction(async (client) => {
      const booking = await this.call(
        client,
        'select public.register_legacy_payment_booking($1,$2,$3,$4) as result',
        [input.bookingId, input.ownerUserId, input.amountPaise, input.currency || 'INR'],
      );
      const intent = await this.call(
        client,
        'select public.register_legacy_payment_intent($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) as result',
        [
          input.intentId, input.ownerUserId, input.amountPaise, input.currency || 'INR',
          input.purpose || 'booking', input.provider || 'razorpay', input.providerOrderId,
          input.bookingId, input.merchantVpa || null, input.planOrListing || null, 'created',
        ],
      );
      return {
        bookingReplayed: booking.replayed === true,
        intentReplayed: intent.replayed === true,
      };
    });
  }

  async recordEvent(input: LegacyPaymentLedgerEventInput): Promise<LegacyPaymentEventRecord> {
    return this.serviceTransaction(async (client) => {
      const result = await this.call(
        client,
        'select public.record_legacy_payment_event($1,$2,$3,$4,$5,$6,$7,$8) as result',
        [
          input.eventId, input.eventType, input.provider || 'razorpay',
          input.providerOrderId || null, input.providerPaymentId || null,
          input.amountPaise, input.currency || 'INR', input.payloadSha256,
        ],
      );
      return {
        ok: result.ok === true,
        replayed: result.replayed === true,
        eventId: String(result.eventId || input.eventId),
        eventType: String(result.eventType || input.eventType),
        intentId: String(result.intentId || ''),
        bookingId: result.bookingId ? String(result.bookingId) : null,
        status: String(result.status || ''),
        bookingPaymentStatus: result.bookingPaymentStatus ? String(result.bookingPaymentStatus) : null,
        outcome: String(result.outcome || ''),
        refundPaise: result.refundPaise === null || result.refundPaise === undefined ? null : Number(result.refundPaise),
        auditId: result.auditId === null || result.auditId === undefined ? null : Number(result.auditId),
      };
    });
  }

  async recordUtr(intentId: string, utrNumber: string): Promise<LegacyPaymentUtrResult> {
    return this.serviceTransaction(async (client) => {
      const result = await this.call(
        client,
        'select public.record_legacy_upi_utr($1,$2) as result',
        [intentId, utrNumber],
      );
      return {
        ok: result.ok === true,
        replayed: result.replayed === true,
        verified: result.verified === true,
        status: String(result.status || ''),
        intentId: String(result.intentId || intentId),
        utrNumber: String(result.utrNumber || utrNumber),
        ...(result.amount === undefined ? {} : { amount: Number(result.amount) }),
        ...(result.message === undefined ? {} : { message: String(result.message) }),
      };
    });
  }
}
