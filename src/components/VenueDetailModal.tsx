import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Heart,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  Share2,
  ShieldCheck,
  Snowflake,
  Users,
  Zap,
  Car,
  Armchair,
} from 'lucide-react';
import type { MarketplaceListing } from '../types/marketplace';
import SafeImage from './SafeImage';
import { BOS_CALL_HREF, callHrefForPhone, whatsappHref, whatsappHrefForPhone } from '../lib/contactNumbers';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { listingImageSources } from '../lib/media/signedStorageUrl';

interface VenueDetailModalProps {
  listing: MarketplaceListing;
  onClose: () => void;
  onChat: () => void;
  onRequestAvailability: () => void;
  /** Render as a dedicated routed page under the global header. */
  inline?: boolean;
}

const TABS = ['Overview', 'Amenities', 'Timings', 'Policies'] as const;
type Tab = (typeof TABS)[number];

const field = (listing: MarketplaceListing, key: string): string => {
  const raw = listing.customFieldValues?.[key];
  if (raw === undefined || raw === null || raw === '') return '';
  return String(raw);
};

const money = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export function VenueDetailModal({ listing, onClose, onChat, onRequestAvailability, inline = false }: VenueDetailModalProps) {
  const [visit, setVisit] = useState({ name: '', phone: '', date: '' });
  const [visitSent, setVisitSent] = useState(false);
  const [reviews, setReviews] = useState<Array<{ name: string; rating: number; comment: string; date: string }>>(() => {
    try { const raw = JSON.parse(localStorage.getItem('bos_venue_reviews_v1') || '{}'); return Array.isArray(raw[listing.id]) ? raw[listing.id] : []; } catch { return []; }
  });
  const [reviewForm, setReviewForm] = useState({ name: '', rating: 5, comment: '' });
  const [reviewSent, setReviewSent] = useState(false);

  const [tab, setTab] = useState<Tab>('Overview');
  const [imgIdx, setImgIdx] = useState(0);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const swipeX = useRef<number | null>(null);
  // Overlay venue details trap focus. Inline pages use the global header Back.
  useDialogFocus(!inline, onClose, panelRef);

  const images = listingImageSources(listing);
  useEffect(() => {
    setImgIdx(0);
  }, [listing.id]);
  const safeIdx = images.length ? imgIdx % images.length : 0;
  const showPrev = () => setImgIdx((i) => (i - 1 + images.length) % images.length);
  const showNext = () => setImgIdx((i) => (i + 1) % images.length);
  const capacity = field(listing, 'capacity') || field(listing, 'seatingCapacity');
  const acType = field(listing, 'acType') || field(listing, 'venueType') || field(listing, 'acHallType');
  const parking = field(listing, 'parkingCapacity');
  const power = field(listing, 'powerBackup') || field(listing, 'guestRooms');
  const stage = field(listing, 'stageSpecs');
  const sound = field(listing, 'soundLight') || field(listing, 'decorationSound');
  const decor = field(listing, 'decorationPolicy') || field(listing, 'decorationSound');
  const operatingHours = field(listing, 'operatingHours');
  const cancellation = field(listing, 'cancellationPolicy');
  const catering = field(listing, 'cateringPolicy');
  const ownership = field(listing, 'ownership');
  const approval = field(listing, 'approvalRequired');

  const packages = field(listing, 'packages') || field(listing, 'packageDetails');
  const foodCatering = field(listing, 'foodCatering') || catering;
  const slotPreview = [
    { label: 'Morning slot', time: '09:00 AM – 02:00 PM', price: field(listing, 'morningPrice') || money(listing.price) },
    { label: 'Evening slot', time: '04:00 PM – 11:00 PM', price: field(listing, 'eveningPrice') || money(listing.price) },
  ];

  const strip = useMemo(
    () =>
      [
        { icon: Users, label: 'Capacity', value: capacity },
        { icon: Snowflake, label: 'AC', value: acType },
        { icon: Car, label: 'Parking', value: parking },
        { icon: Armchair, label: 'Seating', value: capacity },
        { icon: Zap, label: 'Power', value: power },
      ].filter((item) => item.value),
    [capacity, acType, parking, power],
  );

  const share = async () => {
    const url = `${window.location.origin}${window.location.pathname}#venue-${listing.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: listing.title, url });
      } else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      /* user cancelled */
    }
  };

  const rows = (items: Array<{ label: string; value: string }>) =>
    items.filter((r) => r.value).map((r) => (
      <div key={r.label} className="flex items-start justify-between gap-3 border-b border-slate-100 py-2 last:border-0">
        <span className="shrink-0 text-[11.5px] font-semibold text-slate-500">{r.label}</span>
        <span className="text-right text-[12px] font-bold text-slate-800">{r.value}</span>
      </div>
    ));

  return (
    <div
      ref={panelRef}
      tabIndex={-1}
      className={inline ? 'min-h-0 w-full flex-1 overflow-y-auto bg-[#faf9ff]' : 'fixed inset-0 z-[95] overflow-y-auto bg-[#faf9ff]'}
      role={inline ? 'region' : 'dialog'}
      aria-modal={inline ? undefined : true}
      aria-labelledby="venue-detail-title"
    >
      <div className="mx-auto w-full max-w-6xl pb-28">
        {/* Gallery */}
        <div className="relative">
          <div
            className="relative h-60 w-full overflow-hidden rounded-b-[28px] bg-slate-200 sm:h-80"
            onTouchStart={(event) => {
              swipeX.current = event.changedTouches[0]?.clientX ?? null;
            }}
            onTouchEnd={(event) => {
              if (swipeX.current == null || images.length < 2) return;
              const dx = (event.changedTouches[0]?.clientX ?? swipeX.current) - swipeX.current;
              if (dx > 40) showPrev();
              else if (dx < -40) showNext();
              swipeX.current = null;
            }}
          >
            {images[safeIdx] ? (
              <SafeImage
                src={images[safeIdx]}
                alt={listing.title}
                className="h-full w-full object-cover"
                category="venues"
                sizes="100vw"
              />
            ) : (
              <div role="img" aria-label="No venue photo provided" className="flex h-full w-full items-center justify-center bg-violet-50 text-sm font-semibold text-violet-700">
                No venue photo provided
              </div>
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/15" />
            <div className="absolute left-3 top-14 z-10 flex flex-wrap gap-1.5">
              <span className="rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-black text-slate-800">{listing.subcategory || 'Marriage Hall'}</span>
              {listing.isVerified ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 text-[10px] font-black text-white"><ShieldCheck className="h-3 w-3" /> Verified Space</span> : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Back"
              className="absolute left-3 top-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-slate-800 shadow-sm"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="absolute right-3 top-3 z-10 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSaved((s) => !s)}
                aria-label="Favorite"
                aria-pressed={saved}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow-sm"
              >
                <Heart className={`h-4 w-4 ${saved ? 'fill-[#7c3aed] text-[#7c3aed]' : ''}`} />
              </button>
              <button
                type="button"
                onClick={share}
                aria-label="Share"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow-sm"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Share2 className="h-4 w-4" />}
              </button>
            </div>
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={showPrev}
                  aria-label="Previous photo"
                  className="absolute left-3 top-1/2 z-10 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={showNext}
                  aria-label="Next photo"
                  className="absolute right-3 top-1/2 z-10 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}
            {listing.isVerified && (
              <span className="absolute bottom-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-[#7c3aed] px-2.5 py-1 text-[10px] font-bold text-white">
                <ShieldCheck className="h-3 w-3" /> Verified venue
              </span>
            )}
            {images.length > 1 && (
              <div className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 gap-1.5">
                {images.map((src, i) => (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setImgIdx(i)}
                    aria-label={`Photo ${i + 1}`}
                    className={`h-1.5 rounded-full ${i === safeIdx ? 'w-4 bg-white' : 'w-1.5 bg-white/60'}`}
                  />
                ))}
              </div>
            )}
          </div>
          {images.length > 1 && (
            <div className="flex gap-1.5 overflow-x-auto px-3 pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {images.map((src, i) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setImgIdx(i)}
                  aria-label={`Photo ${i + 1}`}
                  className={`h-12 w-16 shrink-0 overflow-hidden rounded-lg border ${i === safeIdx ? 'border-[#7c3aed]' : 'border-transparent'}`}
                >
                  <SafeImage src={src} alt={`${listing.title} venue photo`} className="h-full w-full object-cover" category="venues" sizes="120px" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Title card */}
        <div className="relative mt-3 px-3 sm:px-4">
          <div className="rounded-2xl bg-white p-4 shadow-[0_6px_22px_rgba(91,33,182,0.10)]">
            <h1 id="venue-detail-title" className="text-[17px] font-black leading-6 text-[#1e1b4b] sm:text-[20px]">
              {listing.title}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold text-slate-500">
              <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {listing.location.area}, {listing.location.city}</span>
              {typeof listing.providerRating === 'number' && Number.isFinite(listing.providerRating) && listing.reviewCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {listing.providerRating.toFixed(1)} · {listing.reviewCount} {listing.reviewCount === 1 ? 'review' : 'reviews'}
                </span>
              )}
              {capacity && (
                <span className="inline-flex items-center gap-1">· <Users className="h-3 w-3" /> Capacity: {capacity} guests</span>
              )}
              {parking && (
                <span className="inline-flex items-center gap-1">· <Car className="h-3 w-3" /> {parking} parking spots</span>
              )}
              {listing.location.distanceKm !== undefined && (
                <span>· {listing.location.distanceKm} km away</span>
              )}
            </div>
            <div className="mt-2 flex items-end justify-between">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Starting from</p>
                <p className="text-[22px] font-black text-[#1e1b4b]">
                  {money(listing.price)}<span className="text-[11px] font-semibold text-slate-500">{listing.priceUnit || '/day'}</span>
                </p>
              </div>
              <span className="rounded-full bg-[#f5f3ff] px-2.5 py-1 text-[10px] font-bold text-[#6d28d9]">
                {listing.subcategory || 'Venue'}
              </span>
            </div>
          </div>
        </div>

        {/* Amenities strip */}
        {strip.length > 0 && (
          <div className="mt-3 grid grid-cols-5 gap-1.5 px-3 sm:px-4">
            {strip.map(({ icon: Icon, label, value }) => (
              <div key={label} className="flex flex-col items-center rounded-xl bg-white px-1 py-2 text-center shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
                <Icon className="h-3.5 w-3.5 text-[#7c3aed]" />
                <span className="mt-0.5 text-[8.5px] font-bold uppercase tracking-wide text-slate-400">{label}</span>
                <span className="line-clamp-2 text-[9px] font-bold leading-tight text-slate-700">{value}</span>
              </div>
            ))}
          </div>
        )}

        {/* Tabs + sticky booking sidebar */}
        <div className="mt-3 grid gap-3 px-3 sm:px-4 lg:grid-cols-[minmax(0,1fr)_330px] lg:items-start">
          <div className="min-w-0">
          <div className="flex gap-1 overflow-x-auto rounded-full bg-white p-1 shadow-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {TABS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                aria-selected={tab === t}
                className={`flex-1 shrink-0 rounded-full px-3 py-1.5 text-[11.5px] font-bold transition ${tab === t ? 'bg-[#7c3aed] text-white' : 'text-slate-600'}`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="mt-2 rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
            {tab === 'Overview' && (
              <div className="space-y-2">
                <p className="text-[12.5px] leading-5 text-slate-600">{listing.description}</p>
                <div className="pt-1">
                  {rows([
                    { label: 'Venue type', value: field(listing, 'venueType') },
                    { label: 'Ownership', value: ownership },
                    { label: 'Approvals', value: approval },
                  ])}
                </div>
                {(capacity || field(listing, 'floatingCapacity') || field(listing, 'hallArea')) && (
                  <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
                    <p className="bg-slate-50 px-3 py-2 text-[11px] font-black uppercase tracking-wide text-slate-600">Hall capacities</p>
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-[#fef2f2] text-[10px] uppercase tracking-wide text-slate-500">
                        <tr><th className="px-3 py-1.5">Hall / area</th><th className="px-3 py-1.5">Capacity</th><th className="px-3 py-1.5">Area</th></tr>
                      </thead>
                      <tbody>
                        <tr className="border-t border-slate-100">
                          <td className="px-3 py-2 font-semibold text-slate-800">Main hall</td>
                          <td className="px-3 py-2 text-slate-600">{capacity ? `${capacity} guests` : 'On request'}</td>
                          <td className="px-3 py-2 text-slate-600">{field(listing, 'hallArea') || '—'}</td>
                        </tr>
                        {field(listing, 'floatingCapacity') && (
                          <tr className="border-t border-slate-100">
                            <td className="px-3 py-2 font-semibold text-slate-800">Floating</td>
                            <td className="px-3 py-2 text-slate-600">{field(listing, 'floatingCapacity')} guests</td>
                            <td className="px-3 py-2 text-slate-600">—</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="mt-3 rounded-xl border border-violet-100 bg-violet-50/50 p-3">
                  <p className="text-[12px] font-black text-slate-900">Schedule your visit</p>
                  <p className="mt-0.5 text-[10.5px] text-slate-500">Book a venue tour or food tasting.</p>
                  {visitSent ? (
                    <p className="mt-2 rounded-lg bg-emerald-50 p-2 text-[11px] font-semibold text-emerald-800">Visit request recorded for {visit.date}. The venue will confirm.</p>
                  ) : (
                    <form className="mt-2 grid grid-cols-2 gap-2" onSubmit={(event) => {
                      event.preventDefault();
                      if (!visit.name.trim() || visit.phone.replace(/\D/g, '').length < 10 || !visit.date) return;
                      try {
                        const key = 'bos_venue_visits_v1';
                        const list = JSON.parse(localStorage.getItem(key) || '[]');
                        list.push({ ...visit, listingId: listing.id, listingTitle: listing.title, createdAt: new Date().toISOString() });
                        localStorage.setItem(key, JSON.stringify(list));
                      } catch { /* best effort */ }
                      setVisitSent(true);
                    }}>
                      <input required value={visit.name} onChange={(event) => setVisit({ ...visit, name: event.target.value })} placeholder="Your name" aria-label="Visit name" className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-[11px]" />
                      <input required type="tel" value={visit.phone} onChange={(event) => setVisit({ ...visit, phone: event.target.value })} placeholder="Phone" aria-label="Visit phone" className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-[11px]" />
                      <input required type="date" value={visit.date} onChange={(event) => setVisit({ ...visit, date: event.target.value })} aria-label="Visit date" className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-[11px]" />
                      <button type="submit" className="h-9 rounded-lg bg-[#7c3aed] text-[11px] font-bold text-white">Schedule visit</button>
                    </form>
                  )}
                </div>
              </div>
            )}

            {tab === 'Amenities' && (
              <div>
                {rows([
                  { label: 'Capacity / seating', value: capacity },
                  { label: 'Air conditioning', value: acType },
                  { label: 'Parking', value: parking },
                  { label: 'Power backup', value: power },
                  { label: 'Stage', value: stage },
                  { label: 'Sound & lighting', value: sound },
                  { label: 'Decoration', value: decor },
                ])}
                {[capacity, acType, parking, power, stage, sound, decor].every((v) => !v) && (
                  <p className="text-[12px] text-slate-500">No amenities have been published for this venue yet.</p>
                )}
              </div>
            )}

            {tab === 'Timings' && (
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f5f3ff] text-[#7c3aed]">
                  <Clock className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[12.5px] font-bold text-slate-800">Operating hours</p>
                  <p className="text-[12px] text-slate-600">{operatingHours || 'Not published yet.'}</p>
                  <p className="mt-1 text-[10.5px] text-slate-400">Timings are confirmed by the venue when you request availability.</p>
                </div>
              </div>
            )}

            {tab === 'Policies' && (
              <div>
                {rows([
                  { label: 'Catering policy', value: catering },
                  { label: 'Cancellation policy', value: cancellation },
                  { label: 'Approvals required', value: approval },
                ])}
                {[catering, cancellation, approval].every((v) => !v) && (
                  <p className="text-[12px] text-slate-500">No policies have been published for this venue yet.</p>
                )}
              </div>
            )}
          </div>

          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <section className="rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)]" aria-label="Curated packages">
              <h2 className="text-[13px] font-black text-slate-900">Curated Packages</h2>
              {packages ? (
                <p className="mt-2 whitespace-pre-line text-[11.5px] leading-5 text-slate-600">{packages}</p>
              ) : (
                <p className="mt-2 text-[11.5px] leading-5 text-slate-500">The venue shares custom packages for your guest count and date. Ask the host for a package quote.</p>
              )}
              <button type="button" onClick={onRequestAvailability} className="mt-2 h-9 w-full rounded-lg border border-[#7c3aed] text-[11px] font-bold text-[#6d28d9]">Ask for package quote</button>
            </section>
            <section className="rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)]" aria-label="Food and catering">
              <h2 className="text-[13px] font-black text-slate-900">Food &amp; Catering</h2>
              <p className="mt-2 text-[11.5px] leading-5 text-slate-600">{foodCatering || 'Catering is arranged with the venue. Confirm menu, per-plate pricing and tasting options with the host.'}</p>
              <p className="mt-2 text-[10px] text-slate-500">Food preferences and guest counts are confirmed at booking.</p>
            </section>
          </div>

          <section className="mt-2 rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)]" aria-label="Customer reviews">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[13px] font-black text-slate-900">Customer Reviews</h2>
              <span className="text-[10.5px] font-semibold text-slate-500">{reviews.length ? `${(reviews.reduce((sum, item) => sum + item.rating, 0) / reviews.length).toFixed(1)} ★ · ${reviews.length}` : 'No reviews yet'}</span>
            </div>
            <div className="mt-2 space-y-1.5">
              {reviews.slice(0, 5).map((review, index) => (
                <div key={`${review.name}-${index}`} className="rounded-lg bg-slate-50 px-3 py-2">
                  <p className="text-[11px] font-bold text-slate-800">{review.name} <span className="font-semibold text-amber-500">{'★'.repeat(review.rating)}</span></p>
                  <p className="text-[10.5px] text-slate-600">{review.comment}</p>
                </div>
              ))}
            </div>
            {reviewSent ? <p className="mt-2 rounded-lg bg-emerald-50 px-2 py-1.5 text-[10.5px] font-semibold text-emerald-800">Thanks — your review was added.</p> : (
              <form className="mt-2 space-y-1.5" onSubmit={(event) => {
                event.preventDefault();
                if (!reviewForm.name.trim() || reviewForm.comment.trim().length < 4) return;
                const next = [{ ...reviewForm, date: new Date().toISOString().slice(0, 10) }, ...reviews];
                setReviews(next);
                try { const raw = JSON.parse(localStorage.getItem('bos_venue_reviews_v1') || '{}'); raw[listing.id] = next; localStorage.setItem('bos_venue_reviews_v1', JSON.stringify(raw)); } catch { /* best effort */ }
                setReviewForm({ name: '', rating: 5, comment: '' });
                setReviewSent(true);
              }}>
                <div className="grid grid-cols-2 gap-2">
                  <input required value={reviewForm.name} onChange={(event) => setReviewForm({ ...reviewForm, name: event.target.value })} placeholder="Your name" aria-label="Review name" className="h-9 rounded-lg border border-slate-200 px-2 text-[11px]" />
                  <select value={reviewForm.rating} onChange={(event) => setReviewForm({ ...reviewForm, rating: Number(event.target.value) })} aria-label="Review rating" className="h-9 rounded-lg border border-slate-200 px-2 text-[11px]">
                    {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} ★</option>)}
                  </select>
                </div>
                <textarea required value={reviewForm.comment} onChange={(event) => setReviewForm({ ...reviewForm, comment: event.target.value })} placeholder="Share your experience" aria-label="Review comment" rows={2} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-[11px]" />
                <button type="submit" className="h-9 w-full rounded-lg bg-slate-900 text-[11px] font-bold text-white">Write a review</button>
              </form>
            )}
          </section>

          <section className="mt-2 overflow-hidden rounded-2xl bg-white shadow-[0_2px_10px_rgba(15,23,42,0.04)]" aria-label="Location">
            <div className="flex items-center justify-between px-4 py-3">
              <h2 className="text-[13px] font-black text-slate-900">Location</h2>
              <a href={`https://maps.google.com/?q=${encodeURIComponent(`${listing.title} ${listing.location.area} ${listing.location.city}`)}`} target="_blank" rel="noreferrer" className="text-[10.5px] font-bold text-[#7c3aed]">Open in Maps →</a>
            </div>
            <iframe title={`Map for ${listing.title}`} src={`https://maps.google.com/maps?q=${encodeURIComponent(`${listing.title} ${listing.location.area} ${listing.location.city}`)}&output=embed`} className="h-44 w-full border-0" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
          </section>
          </div>

          <aside className="space-y-2 lg:sticky lg:top-3" aria-label="Booking and host contact">
            <section className="rounded-2xl bg-white p-4 shadow-[0_4px_16px_rgba(91,33,182,0.10)]">
              <p className="text-[9.5px] font-black uppercase tracking-wide text-slate-400">Starting rate</p>
              <p className="mt-0.5 text-[24px] font-black leading-tight text-[#1e1b4b]">{money(listing.price)}<span className="text-[11px] font-semibold text-slate-500"> / {listing.priceUnit || 'slot'}</span></p>
              <p className="text-[10px] font-semibold text-emerald-700">+ GST as applicable · No payment now</p>
              <p className="mt-1 text-[10px] font-semibold text-slate-500">{cancellation ? cancellation.slice(0, 60) : 'Free cancellation as per venue policy'}</p>
              <button type="button" onClick={onRequestAvailability} className="mt-3 h-11 w-full rounded-xl bg-[#7c3aed] text-[12px] font-black text-white">Check Availability &amp; Book Slot</button>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <a href={callHrefForPhone(listing.providerPhone)} className="inline-flex h-10 items-center justify-center gap-1 rounded-lg border border-emerald-300 text-[11px] font-bold text-emerald-700"><Phone className="h-3.5 w-3.5" /> Call Host</a>
                <a href={whatsappHrefForPhone(listing.providerPhone, `Hi, I am interested in ${listing.title}. Please share availability and pricing.`)} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center justify-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 text-[11px] font-bold text-emerald-700"><MessageCircle className="h-3.5 w-3.5" /> WhatsApp</a>
              </div>
            </section>

            <section className="rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between"><p className="text-[11.5px] font-black text-slate-900">Available slots preview</p><span className="text-[9px] font-bold text-slate-400">INDICATIVE</span></div>
              <div className="mt-2 space-y-1.5">
                {slotPreview.map((slot) => (
                  <div key={slot.label} className="rounded-lg bg-slate-50 px-2.5 py-2">
                    <div className="flex items-center justify-between gap-2"><p className="text-[10.5px] font-bold text-slate-800">{slot.label}</p><p className="text-[11px] font-black text-[#6d28d9]">{slot.price}</p></div>
                    <p className="text-[9.5px] text-slate-500">{slot.time}</p>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[9px] leading-4 text-slate-500">Final slot price and availability are confirmed by the venue.</p>
            </section>

            <section className="rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
              <p className="text-[11.5px] font-black text-slate-900">Why book here?</p>
              <ul className="mt-1.5 space-y-1 text-[10.5px] font-semibold text-slate-600">
                <li className="flex items-center gap-1.5"><Check className="h-3 w-3 text-emerald-600" /> Verified venue details</li>
                <li className="flex items-center gap-1.5"><Check className="h-3 w-3 text-emerald-600" /> Direct host contact</li>
                <li className="flex items-center gap-1.5"><Check className="h-3 w-3 text-emerald-600" /> Availability checked before booking</li>
              </ul>
            </section>
          </aside>
        </div>
      </div>

      {/* Sticky actions */}
      <div className="fixed inset-x-0 bottom-0 z-[96] border-t border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto grid w-full max-w-4xl grid-cols-2 gap-2 px-3 py-2.5 sm:grid-cols-4">
          <a
            href={callHrefForPhone(listing.providerPhone)}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-emerald-600 text-[11.5px] font-bold text-emerald-700 transition hover:bg-emerald-50 dark:text-emerald-300"
          >
            <Phone className="h-4 w-4" /> Call Now
          </a>
          <a
            href={whatsappHrefForPhone(listing.providerPhone, `Hi, I am interested in ${listing.title}. Please share availability and pricing.`)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-emerald-600 bg-emerald-50 text-[11.5px] font-bold text-emerald-700 transition hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-300"
          >
            <MessageCircle className="h-4 w-4" /> WhatsApp
          </a>
          <button
            type="button"
            onClick={onChat}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[#7c3aed] text-[11.5px] font-bold text-[#6d28d9] transition hover:bg-[#f5f3ff] dark:text-violet-300"
          >
            <MessageSquare className="h-4 w-4" /> Chat
          </button>
          <button
            type="button"
            onClick={onRequestAvailability}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#7c3aed] text-[11.5px] font-bold text-white transition hover:bg-[#6d28d9]"
          >
            Book Hall
          </button>
        </div>
      </div>
    </div>
  );
}
