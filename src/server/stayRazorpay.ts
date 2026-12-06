import crypto from 'crypto';

/**
 * Razorpay helpers for Hotels & Stays.
 *
 * Production settlement never trusts a browser callback. Orders and UPI QR
 * codes are created against the PostgreSQL quote; capture/refund is applied
 * only after a raw-body webhook signature or a server-side payment fetch.
 */

export class StayRazorpayError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    message?: string,
  ) {
    super(message || code);
  }
}

export function stayPaymentSandboxEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.BOS_PAYMENT_SANDBOX === '1'
    && env.NODE_ENV !== 'production'
    && String(env.BOS_PAYMENT_SANDBOX_SECRET || '').trim().length >= 16;
}

export function stayRazorpayKeysConfigured(env: NodeJS.ProcessEnv): boolean {
  return Boolean(String(env.RAZORPAY_KEY_ID || '').trim() && String(env.RAZORPAY_KEY_SECRET || '').trim());
}

export function stayRazorpayWebhookConfigured(env: NodeJS.ProcessEnv): boolean {
  return String(env.RAZORPAY_WEBHOOK_SECRET || '').trim().length >= 16;
}

export function stayRazorpayIsTestKey(env: NodeJS.ProcessEnv): boolean {
  return String(env.RAZORPAY_KEY_ID || '').trim().startsWith('rzp_test_');
}

/** Checkout and verified UPI are offered only when they can be reconciled. */
export function stayRazorpayReady(env: NodeJS.ProcessEnv): boolean {
  if (!stayRazorpayKeysConfigured(env)) return false;
  // Test keys settle via checkout HMAC plus a server-side payment fetch, but
  // they are non-production credentials: refuse them in production so the
  // production checkout can never target the Razorpay test gateway.
  // Live keys still require a webhook secret so production capture is not
  // browser-callback-only.
  if (stayRazorpayIsTestKey(env)) return env.NODE_ENV !== 'production';
  return stayPaymentSandboxEnabled(env) || stayRazorpayWebhookConfigured(env);
}

function authHeader(env: NodeJS.ProcessEnv): string {
  const keyId = String(env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = String(env.RAZORPAY_KEY_SECRET || '').trim();
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
}

function safeEqual(provided: string, expected: string): boolean {
  if (!provided || !expected || provided.length !== expected.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(provided, 'utf-8'), Buffer.from(expected, 'utf-8'));
  } catch {
    return false;
  }
}

export function verifyRazorpayWebhookSignature(
  rawBody: Buffer,
  signature: string,
  webhookSecret: string,
): boolean {
  if (!Buffer.isBuffer(rawBody) || rawBody.length === 0) return false;
  const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
  return safeEqual(String(signature || ''), expected);
}

export function verifyRazorpayCheckoutSignature(
  orderId: string,
  paymentId: string,
  signature: string,
  keySecret: string,
): boolean {
  if (!orderId || !paymentId || !signature || !keySecret) return false;
  const expected = crypto.createHmac('sha256', keySecret).update(`${orderId}|${paymentId}`).digest('hex');
  return safeEqual(signature, expected);
}

export interface StayRazorpayParsedEvent {
  event: string;
  eventType: 'payment.captured' | 'payment.failed' | 'refund.succeeded';
  orderId: string;
  paymentId: string;
  amountPaise: number;
  /** Unique provider event identity: refund id for refunds, payment id otherwise. */
  eventReference: string;
}

export type StayRazorpayParsed = StayRazorpayParsedEvent | { ignored: true; event: string };

/**
 * Pure parser for Razorpay webhook bodies.
 *
 * Event identity must use the provider's unique object id. A refund event
 * carries both `refund.id` (unique per refund) and `payment_id` (shared by all
 * refunds of that payment); keying the event on `payment_id` made two refunds
 * for the same payment collide and the second was silently treated as a
 * replay. Captures/failures key on the payment id as before.
 */
export function parseStayRazorpayEvent(body: any): StayRazorpayParsed {
  const event = String(body?.event || '').trim();
  const payment = body?.payload?.payment?.entity || {};
  const refund = body?.payload?.refund?.entity || {};
  const qr = body?.payload?.qr_code?.entity || {};
  if (event === 'payment.captured' || event === 'qr_code.credited') {
    const paymentId = String(payment.id || '').trim();
    return {
      event,
      eventType: 'payment.captured',
      orderId: String(payment.order_id || qr.id || '').trim(),
      paymentId,
      amountPaise: Number(payment.amount),
      eventReference: paymentId || String(qr.id || '').trim(),
    };
  }
  if (event === 'payment.failed') {
    const paymentId = String(payment.id || '').trim();
    return {
      event,
      eventType: 'payment.failed',
      orderId: String(payment.order_id || qr.id || '').trim(),
      paymentId,
      amountPaise: Number(payment.amount),
      eventReference: paymentId,
    };
  }
  if (event === 'refund.processed') {
    const paymentId = String(refund.payment_id || payment.id || '').trim();
    const refundId = String(refund.id || '').trim();
    return {
      event,
      eventType: 'refund.succeeded',
      orderId: String(payment.order_id || '').trim(),
      paymentId,
      amountPaise: Number(refund.amount || payment.amount),
      eventReference: refundId || `${paymentId}:${String(refund.amount ?? '')}`,
    };
  }
  return { ignored: true, event };
}

export async function createStayRazorpayOrder(
  env: NodeJS.ProcessEnv,
  amountPaise: number,
  receipt: string,
): Promise<{ orderId: string; sandbox: boolean }> {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw new StayRazorpayError('INVALID_ORDER_AMOUNT', 400);
  }
  if (!stayRazorpayKeysConfigured(env) && !stayPaymentSandboxEnabled(env)) {
    throw new StayRazorpayError('RAZORPAY_NOT_CONFIGURED', 503);
  }
  if (stayPaymentSandboxEnabled(env)) {
    return { orderId: `order_sandbox_${crypto.randomUUID().replace(/-/g, '').slice(0, 18)}`, sandbox: true };
  }
  let response: Response;
  try {
    response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { Authorization: authHeader(env), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: receipt.slice(0, 40),
        payment_capture: 1,
      }),
    });
  } catch {
    throw new StayRazorpayError('RAZORPAY_UNREACHABLE', 502);
  }
  if (!response.ok) throw new StayRazorpayError('RAZORPAY_ORDER_FAILED', 502);
  const payload = await response.json().catch(() => ({}));
  const orderId = String(payload?.id || '').trim();
  if (!orderId) throw new StayRazorpayError('RAZORPAY_ORDER_FAILED', 502);
  return { orderId, sandbox: false };
}

export async function createStayRazorpayUpiQr(
  env: NodeJS.ProcessEnv,
  amountPaise: number,
  description: string,
  merchantVpa: string,
  merchantName: string,
  intentHint: string,
): Promise<{ qrId: string; upiUri: string | null; imageUrl: string | null; sandbox: boolean }> {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw new StayRazorpayError('INVALID_ORDER_AMOUNT', 400);
  }
  if (stayPaymentSandboxEnabled(env)) {
    const qrId = `qr_sandbox_${crypto.randomUUID().replace(/-/g, '').slice(0, 18)}`;
    const upiUri = merchantVpa.includes('@')
      ? `upi://pay?pa=${encodeURIComponent(merchantVpa)}&pn=${encodeURIComponent(merchantName || 'BookOurSpace')}&am=${(amountPaise / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent(description.slice(0, 50))}&tr=${encodeURIComponent(intentHint)}`
      : null;
    return { qrId, upiUri, imageUrl: null, sandbox: true };
  }
  if (!stayRazorpayKeysConfigured(env)) {
    throw new StayRazorpayError('RAZORPAY_NOT_CONFIGURED', 503);
  }
  const closeBy = Math.floor(Date.now() / 1000) + 30 * 60;
  let response: Response;
  try {
    response = await fetch('https://api.razorpay.com/v1/payments/qr_codes', {
      method: 'POST',
      headers: { Authorization: authHeader(env), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'upi_qr',
        name: (merchantName || 'BookOurSpace').slice(0, 40),
        usage: 'single_use',
        fixed_amount: true,
        payment_amount: amountPaise,
        description: description.slice(0, 80),
        close_by: closeBy,
        notes: { module: 'stays', hint: intentHint.slice(0, 40) },
      }),
    });
  } catch {
    throw new StayRazorpayError('RAZORPAY_UNREACHABLE', 502);
  }
  if (!response.ok) throw new StayRazorpayError('RAZORPAY_UPI_QR_FAILED', 502);
  const payload = await response.json().catch(() => ({}));
  const qrId = String(payload?.id || '').trim();
  if (!qrId) throw new StayRazorpayError('RAZORPAY_UPI_QR_FAILED', 502);
  const imageUrl = String(payload?.image_url || '').trim() || null;
  return { qrId, upiUri: null, imageUrl, sandbox: false };
}

export async function fetchStayRazorpayPayment(
  env: NodeJS.ProcessEnv,
  paymentId: string,
): Promise<{ id: string; status: string; amount: number; orderId: string; method: string }> {
  if (stayPaymentSandboxEnabled(env) && paymentId.startsWith('pay_sandbox_')) {
    return { id: paymentId, status: 'captured', amount: 0, orderId: '', method: 'sandbox' };
  }
  if (!stayRazorpayKeysConfigured(env)) {
    throw new StayRazorpayError('RAZORPAY_NOT_CONFIGURED', 503);
  }
  let response: Response;
  try {
    response = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: authHeader(env) },
    });
  } catch {
    throw new StayRazorpayError('RAZORPAY_UNREACHABLE', 502);
  }
  if (!response.ok) throw new StayRazorpayError('RAZORPAY_PAYMENT_LOOKUP_FAILED', 502);
  const payload = await response.json().catch(() => ({}));
  return {
    id: String(payload?.id || '').trim(),
    status: String(payload?.status || '').trim(),
    amount: Number(payload?.amount),
    orderId: String(payload?.order_id || '').trim(),
    method: String(payload?.method || '').trim(),
  };
}

/**
 * Canonical provider-event id for one Razorpay refund. Admin immediate
 * settlement and the `refund.processed` webhook must use the SAME id so the
 * second delivery is an idempotent replay (payment_provider_events primary
 * key), not a new event that the settlement function rejects as
 * PAYMENT_NOT_VERIFIED after the intent is already refunded.
 */
export function stayRefundSettlementEventId(refundId: string): string {
  return `razorpay:stay:refund.processed:${String(refundId || '').trim()}`;
}

export interface StayRazorpayRefundResult {
  refundId: string;
  status: 'processed' | 'pending';
  amountPaise: number;
  currency: 'INR';
  sandbox: boolean;
}

/**
 * Validates the provider's refund response against the persisted intent.
 *
 * A refund is only recordable when it refers to the same payment, for the exact
 * requested amount, in INR, and is either processed or pending. A pending
 * refund must not mark the booking refunded: the signed `refund.processed`
 * webhook settles it later.
 */
export function readStayRazorpayRefundResult(
  payload: any,
  expected: { paymentId: string; amountPaise: number },
): { refundId: string; status: 'processed' | 'pending'; amountPaise: number; currency: 'INR' } {
  const refundId = String(payload?.id || '').trim();
  if (!refundId) throw new StayRazorpayError('RAZORPAY_REFUND_FAILED', 502);
  const paymentId = String(payload?.payment_id || '').trim();
  if (paymentId !== expected.paymentId) {
    throw new StayRazorpayError('REFUND_PAYMENT_MISMATCH', 409);
  }
  const amountPaise = Number(payload?.amount);
  if (!Number.isInteger(amountPaise) || amountPaise !== expected.amountPaise) {
    throw new StayRazorpayError('REFUND_AMOUNT_MISMATCH', 409);
  }
  const currency = String(payload?.currency || '').trim().toUpperCase();
  if (currency !== 'INR') throw new StayRazorpayError('REFUND_CURRENCY_MISMATCH', 409);
  const status = String(payload?.status || '').trim().toLowerCase();
  if (status !== 'processed' && status !== 'pending') {
    throw new StayRazorpayError('REFUND_NOT_ACCEPTED', 502);
  }
  return { refundId, status, amountPaise, currency: 'INR' };
}

export async function refundStayRazorpayPayment(
  env: NodeJS.ProcessEnv,
  paymentId: string,
  amountPaise: number,
  idempotencyKey?: string,
): Promise<StayRazorpayRefundResult> {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw new StayRazorpayError('INVALID_REFUND_AMOUNT', 400);
  }
  if (stayPaymentSandboxEnabled(env)) {
    return {
      refundId: `rfnd_sandbox_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
      status: 'processed',
      amountPaise,
      currency: 'INR',
      sandbox: true,
    };
  }
  if (!stayRazorpayKeysConfigured(env)) {
    throw new StayRazorpayError('RAZORPAY_NOT_CONFIGURED', 503);
  }
  let response: Response;
  try {
    response = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`, {
      method: 'POST',
      headers: {
        Authorization: authHeader(env),
        'Content-Type': 'application/json',
        // A stable per-intent key makes provider-side refund creation
        // idempotent: admin retries or concurrent requests receive the same
        // refund instead of moving money again.
        ...(idempotencyKey ? { 'X-Razorpay-Idempotency-Key': idempotencyKey } : {}),
      },
      body: JSON.stringify({ amount: amountPaise }),
    });
  } catch {
    throw new StayRazorpayError('RAZORPAY_UNREACHABLE', 502);
  }
  if (!response.ok) throw new StayRazorpayError('RAZORPAY_REFUND_FAILED', 502);
  const payload = await response.json().catch(() => ({}));
  const validated = readStayRazorpayRefundResult(payload, { paymentId, amountPaise });
  return { ...validated, sandbox: false };
}
