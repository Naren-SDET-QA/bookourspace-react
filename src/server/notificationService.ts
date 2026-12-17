import { buildWhatsAppLink } from '../lib/contactNumbers';
import {
  buildTransactionalEmail,
  sendTransactionalEmail,
  type TransactionalEmailTemplateId,
  type TransactionalEmailResult,
} from './transactionalEmail';

export type NotificationChannel = 'in_app' | 'email' | 'whatsapp';

export interface NotificationPolicy {
  /** Explicit user consent is required before an outbound channel is used. */
  consentedChannels: readonly NotificationChannel[];
  /** Per-channel preference; false always wins over consent. */
  enabledChannels?: Partial<Record<NotificationChannel, boolean>>;
  /** WhatsApp is link-only and must be explicitly requested by the user. */
  userRequestedWhatsApp?: boolean;
}

export interface NotificationPlan {
  channels: NotificationChannel[];
  reason: string;
}

export interface NotificationEvent {
  idempotencyKey: string;
  template: TransactionalEmailTemplateId;
  recipientUserId?: string;
  recipientEmail?: string;
  recipientPhone?: string | null;
  title: string;
  message: string;
  reference?: string;
  amount?: string;
  module?: string;
  details?: string;
}

export interface NotificationDispatchResult {
  duplicate: boolean;
  inApp: 'created' | 'skipped';
  email: TransactionalEmailResult | { ok: false; error: 'NOT_REQUESTED' };
  whatsappLink: string | null;
}

export interface NotificationDispatchDependencies {
  seen: Set<string>;
  createInApp?: (event: NotificationEvent) => Promise<void> | void;
  environment?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}

/**
 * Policy boundary shared by booking code and AI/RAG callers. AI may suggest
 * context or a channel, but it cannot bypass consent, preferences or the
 * explicit WhatsApp click-to-chat requirement.
 */
export function planNotificationChannels(policy: NotificationPolicy): NotificationPlan {
  const enabled = policy.enabledChannels ?? {};
  const consented = (channel: NotificationChannel) => policy.consentedChannels.includes(channel) && enabled[channel] !== false;
  const channels: NotificationChannel[] = [];
  if (consented('in_app')) channels.push('in_app');
  if (consented('email')) channels.push('email');
  if (policy.userRequestedWhatsApp === true && consented('whatsapp')) channels.push('whatsapp');
  return {
    channels,
    reason: channels.length ? 'CONSENT_AND_PREFERENCES_SATISFIED' : 'NO_APPROVED_CHANNEL',
  };
}

/**
 * Central channel coordinator. WhatsApp is always a draft link; this service
 * never opens a browser or sends a WhatsApp message automatically.
 */
export async function dispatchNotificationEvent(
  event: NotificationEvent,
  dependencies: NotificationDispatchDependencies,
  policy: NotificationPolicy = { consentedChannels: ['in_app', 'email'] },
): Promise<NotificationDispatchResult> {
  if (dependencies.seen.has(event.idempotencyKey)) {
    return { duplicate: true, inApp: 'skipped', email: { ok: false, error: 'NOT_REQUESTED' }, whatsappLink: null };
  }
  dependencies.seen.add(event.idempotencyKey);
  const plan = planNotificationChannels(policy);
  let inApp: 'created' | 'skipped' = 'skipped';
  if (plan.channels.includes('in_app') && dependencies.createInApp && event.recipientUserId) {
    await dependencies.createInApp(event);
    inApp = 'created';
  }
  const email = plan.channels.includes('email') && event.recipientEmail
    ? await sendTransactionalEmail({
      ...buildTransactionalEmail(event.template, {
        to: event.recipientEmail,
        reference: event.reference,
        amount: event.amount,
        module: event.module,
        details: event.details,
      }),
      idempotencyKey: event.idempotencyKey,
    }, dependencies.environment, dependencies.fetchImpl)
    : { ok: false as const, error: 'NOT_REQUESTED' as const };
  return {
    duplicate: false,
    inApp,
    email,
    // Returning a draft link is not delivery and preserves the existing
    // click-to-chat UX. The coordinator never opens it or sends on the user's
    // behalf; policy still controls all actual channel dispatches.
    whatsappLink: buildWhatsAppLink(event.recipientPhone, event.message),
  };
}
