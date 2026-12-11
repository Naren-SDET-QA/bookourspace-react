/** Public BookOurSpace contact number shown on call/WhatsApp actions. */
export const BOS_CONTACT_PHONE = '9966191813';
export const BOS_CONTACT_PHONE_E164 = '919966191813';

export const BOS_CALL_HREF = `tel:+${BOS_CONTACT_PHONE_E164}`;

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
  const digits = String(phone || '').replace(/\D/g, '');
  const e164 = digits.length === 10 ? `91${digits}` : digits.length === 11 && digits.startsWith('0') ? `91${digits.slice(1)}` : digits;
  if (!e164) return whatsappHref(message);
  return `https://wa.me/${e164}${message ? `?text=${encodeURIComponent(message)}` : ''}`;
}
