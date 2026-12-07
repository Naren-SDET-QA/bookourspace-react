import type { Express, Request, Response } from 'express';

export type TransactionalEmailProvider = 'none' | 'smtp' | 'resend';

export interface TransactionalEmailAttachment {
  /** Safe basename only (e.g. receipt-1234.pdf); never a path. */
  filename: string;
  /** Base64 content; validated before any provider call. */
  content: string;
}

export interface TransactionalEmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
  /** Optional PDF/document attachments, delivered by the same configured provider. */
  attachments?: TransactionalEmailAttachment[];
}

export interface TransactionalEmailResult {
  ok: boolean;
  error?: 'MAIL_UNAVAILABLE' | 'MAIL_REJECTED' | 'MAIL_INVALID';
  provider: TransactionalEmailProvider;
}

export type TransactionalEmailTemplateId = 'booking_confirmation' | 'refund_notice' | 'account_closure';

export function buildTransactionalEmail(
  template: TransactionalEmailTemplateId,
  fields: { to: string; reference?: string; amount?: string; module?: string },
): TransactionalEmailMessage {
  const reference = String(fields.reference || 'your booking').trim();
  const amount = String(fields.amount || '').trim();
  const moduleLabel = String(fields.module || 'BookOurSpace').trim();
  if (template === 'refund_notice') {
    const text = amount
      ? `A ${moduleLabel} refund for ${reference} of ${amount} was recorded by the BookOurSpace server. Money movement depends on a verified payment and the payment provider.`
      : `A ${moduleLabel} refund for ${reference} was recorded by the BookOurSpace server. Money movement depends on a verified payment and the payment provider.`;
    return { to: fields.to, subject: `Refund update for ${reference}`, text };
  }
  if (template === 'account_closure') {
    const text = 'Your BookOurSpace account closure request was accepted. Sessions on this account are revoked. Booking, payment, refund, dispute, and audit records are retained.';
    return { to: fields.to, subject: 'BookOurSpace account closed', text };
  }
  const text = amount
    ? `Your ${moduleLabel} booking ${reference} is confirmed. Amount recorded by the server: ${amount}. This message is not a tax invoice.`
    : `Your ${moduleLabel} booking ${reference} is confirmed. This message is not a tax invoice.`;
  return { to: fields.to, subject: `Booking confirmed: ${reference}`, text };
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ATTACHMENT_FILENAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/;
const BASE64_CONTENT = /^[A-Za-z0-9+/]+={0,2}$/;
const MAX_ATTACHMENTS = 5;
const MAX_ATTACHMENT_BASE64_LENGTH = 14 * 1024 * 1024; // ~10 MiB decoded

function attachmentsValid(attachments: TransactionalEmailAttachment[]): boolean {
  if (attachments.length > MAX_ATTACHMENTS) return false;
  return attachments.every((attachment) => (
    attachment
    && typeof attachment.filename === 'string'
    && ATTACHMENT_FILENAME.test(attachment.filename)
    && !attachment.filename.includes('..')
    && typeof attachment.content === 'string'
    && attachment.content.length > 0
    && attachment.content.length <= MAX_ATTACHMENT_BASE64_LENGTH
    && BASE64_CONTENT.test(attachment.content)
  ));
}

export function resolveTransactionalEmailProvider(
  environment: Record<string, string | undefined> = process.env,
): TransactionalEmailProvider {
  const raw = String(environment.BOS_TRANSACTIONAL_EMAIL_PROVIDER || 'none').trim().toLowerCase();
  if (raw === 'smtp' || raw === 'resend') return raw;
  return 'none';
}

export function transactionalEmailConfigured(
  environment: Record<string, string | undefined> = process.env,
): boolean {
  const provider = resolveTransactionalEmailProvider(environment);
  const from = String(environment.BOS_TRANSACTIONAL_EMAIL_FROM || '').trim();
  if (!from || !EMAIL_PATTERN.test(from.replace(/.*<([^>]+)>.*/, '$1'))) return false;
  if (provider === 'resend') return Boolean(environment.RESEND_API_KEY?.trim());
  if (provider === 'smtp') {
    return Boolean(
      environment.SMTP_HOST?.trim()
      && environment.SMTP_USER?.trim()
      && environment.SMTP_PASSWORD?.trim(),
    );
  }
  return false;
}

function invalidRecipient(to: string): boolean {
  return !EMAIL_PATTERN.test(to.trim());
}

export async function sendTransactionalEmail(
  message: TransactionalEmailMessage,
  environment: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<TransactionalEmailResult> {
  const provider = resolveTransactionalEmailProvider(environment);
  const attachments = message.attachments ?? [];
  if (
    invalidRecipient(message.to)
    || !message.subject.trim()
    || !message.text.trim()
    || !attachmentsValid(attachments)
  ) {
    return { ok: false, error: 'MAIL_INVALID', provider };
  }
  if (!transactionalEmailConfigured(environment)) {
    return { ok: false, error: 'MAIL_UNAVAILABLE', provider: transactionalEmailConfigured(environment) ? provider : 'none' };
  }
  const from = String(environment.BOS_TRANSACTIONAL_EMAIL_FROM).trim();
  if (provider === 'resend') {
    const response = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${String(environment.RESEND_API_KEY).trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [message.to.trim()],
        subject: message.subject.trim(),
        text: message.text,
        html: message.html || message.text,
        ...(attachments.length > 0
          ? { attachments: attachments.map(({ filename, content }) => ({ filename, content })) }
          : {}),
      }),
    });
    if (!response.ok) return { ok: false, error: 'MAIL_REJECTED', provider };
    return { ok: true, provider };
  }
  if (provider === 'smtp') {
    const nodemailer = await import('nodemailer') as {
      createTransport: (options: Record<string, unknown>) => {
        sendMail: (options: Record<string, unknown>) => Promise<unknown>;
      };
    };
    const transporter = nodemailer.createTransport({
      host: String(environment.SMTP_HOST).trim(),
      port: Number(environment.SMTP_PORT || 587),
      secure: environment.SMTP_SECURE === '1',
      auth: {
        user: String(environment.SMTP_USER).trim(),
        pass: String(environment.SMTP_PASSWORD).trim(),
      },
    });
    try {
      await transporter.sendMail({
        from,
        to: message.to.trim(),
        subject: message.subject.trim(),
        text: message.text,
        html: message.html || message.text,
        ...(attachments.length > 0
          ? {
              attachments: attachments.map(({ filename, content }) => ({
                filename,
                content,
                encoding: 'base64',
              })),
            }
          : {}),
      });
      return { ok: true, provider };
    } catch {
      return { ok: false, error: 'MAIL_REJECTED', provider };
    }
  }
  return { ok: false, error: 'MAIL_UNAVAILABLE', provider: 'none' };
}

export function registerTransactionalEmailApi(app: Express): void {
  app.get('/api/mail/status', (_request: Request, response: Response) => {
    response.setHeader('Cache-Control', 'no-store');
    const provider = resolveTransactionalEmailProvider();
    const configured = transactionalEmailConfigured();
    response.status(200).json({
      ok: true,
      configured,
      provider: configured ? provider : 'none',
    });
  });
}
