import { MessageCircle, Phone } from 'lucide-react';
import { BOS_CALL_HREF, BOS_CONTACT_PHONE, whatsappHref } from '../lib/contactNumbers';

interface SampleDeskContactProps {
  subject?: string;
  compact?: boolean;
}

export function SampleDeskContact({ subject, compact = false }: SampleDeskContactProps) {
  const message = subject?.trim()
    ? `Hi, I am interested in ${subject.trim()} on BookOurSpace.`
    : 'Hi, I found this service on BookOurSpace.';

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-2" data-testid="sample-desk-contact">
        <a
          href={BOS_CALL_HREF}
          aria-label={`Call ${BOS_CONTACT_PHONE}`}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-600 px-3 text-[12.5px] font-bold text-white"
        >
          <Phone className="h-3.5 w-3.5" aria-hidden="true" /> Call · {BOS_CONTACT_PHONE}
        </a>
        <a
          href={whatsappHref(message)}
          target="_blank"
          rel="noreferrer"
          aria-label={`WhatsApp ${BOS_CONTACT_PHONE}`}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-emerald-600 bg-white px-3 text-[12.5px] font-bold text-emerald-700"
        >
          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" /> WhatsApp · {BOS_CONTACT_PHONE}
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-2" data-testid="sample-desk-contact">
      <p className="text-[11px] font-semibold leading-5 text-slate-500">
        BookOurSpace desk <span className="font-black text-slate-700">{BOS_CONTACT_PHONE}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <a
          href={BOS_CALL_HREF}
          aria-label={`Call ${BOS_CONTACT_PHONE}`}
          className="inline-flex min-h-10 items-center gap-2 rounded-full bg-emerald-600 px-4 text-[13px] font-bold text-white"
        >
          <Phone className="h-4 w-4" aria-hidden="true" /> Call · {BOS_CONTACT_PHONE}
        </a>
        <a
          href={whatsappHref(message)}
          target="_blank"
          rel="noreferrer"
          aria-label={`WhatsApp ${BOS_CONTACT_PHONE}`}
          className="inline-flex min-h-10 items-center gap-2 rounded-full border border-emerald-600 bg-emerald-50 px-4 text-[13px] font-bold text-emerald-800"
        >
          <MessageCircle className="h-4 w-4" aria-hidden="true" /> WhatsApp · {BOS_CONTACT_PHONE}
        </a>
      </div>
    </div>
  );
}

export default SampleDeskContact;
