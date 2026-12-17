/** Public BookOurSpace contact number shown on call/WhatsApp actions. */
export const BOS_CONTACT_PHONE = '9966191813';
export const BOS_CONTACT_PHONE_E164 = '919966191813';

export const BOS_CALL_HREF = `tel:+${BOS_CONTACT_PHONE_E164}`;

/** Normalize an Indian/international phone number for an explicit WhatsApp link. */
export function normalizeWhatsAppPhone(phone: string | null | undefined): string | null {
  const raw = String(phone || '').trim();
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  if (digits.length >= 11 && digits.length <= 15 && !digits.startsWith('0')) return digits;
  return null;
}

/** Build a user-initiated wa.me link; returns null rather than guessing a recipient. */
export function buildWhatsAppLink(phone: string | null | undefined, message?: string): string | null {
  const normalized = normalizeWhatsAppPhone(phone);
  if (!normalized) return null;
  const text = String(message || '').trim();
  return `https://wa.me/${normalized}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

/** Dial an owner number when present; otherwise the public BookOurSpace sample desk number. */
export function callHrefForPhone(phone?: string | null): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) return `tel:+91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `tel:+91${digits.slice(1)}`;
  if (digits.length >= 12 && digits.startsWith('91')) return `tel:+${digits}`;
  if (digits.length >= 10) return `tel:+${digits}`;
  return BOS_CALL_HREF;
}

export function whatsappHref(message?: string): string {
  const query = message?.trim() ? `?text=${encodeURIComponent(message.trim())}` : '';
  return `https://wa.me/${BOS_CONTACT_PHONE_E164}${query}`;
}


/** WhatsApp link for an owner number, falling back to the public sample desk. */
export function whatsappHrefForPhone(phone: string | null | undefined, message?: string): string {
  return buildWhatsAppLink(phone, message) || whatsappHref(message);
}
