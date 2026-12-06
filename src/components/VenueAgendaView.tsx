import React from 'react';
import { ArrowRight, MapPin, Star } from 'lucide-react';
import type { MarketplaceListing } from '../types/marketplace';
import SafeImage from './SafeImage';

/**
 * Agenda-style Venues discovery. This is intentionally a different design from
 * the card grid: one full-width row per venue with an image, the facts an event
 * planner compares, and a single clear action. The venues section is locked to
 * this presentation, so it is the surface a visitor sees for Halls.
 */
export function VenueAgendaView({
  listings,
  onOpen,
}: {
  listings: MarketplaceListing[];
  onOpen: (listing: MarketplaceListing) => void;
}) {
  if (listings.length === 0) return null;
  return (
    <section className="mt-4" aria-label="Venues agenda">
      <div className="mb-2">
        {/* The count shares the title line, so the description never wraps
            underneath it and the two cannot collide at phone widths. */}
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-base font-black text-slate-900 dark:text-white">Venue agenda</h3>
          <span className="shrink-0 whitespace-nowrap text-[11px] font-bold text-slate-500">
            {listings.length} {listings.length === 1 ? 'venue' : 'venues'}
          </span>
        </div>
        <p className="text-[11px] text-slate-500">Full-width venue rows — compare capacity, area and price in one scan.</p>
      </div>
      <ol className="space-y-2.5">
        {listings.map((listing, index) => {
          const photo = listing.images?.[0];
          const price = Number(listing.price || 0);
          const rating = Number(listing.providerRating || 0);
          const area = [listing.location?.area, listing.location?.city].filter(Boolean).join(', ');
          const capacity = String(listing.customFieldValues?.capacity ?? listing.customFieldValues?.seatingCapacity ?? '')
            .match(/\d[\d,]*/)?.[0];
          const currency = !listing.currency || listing.currency === 'INR' ? '₹' : listing.currency;
          return (
            <li key={listing.id}>
              <article>
                <button
                  type="button"
                  onClick={() => onOpen(listing)}
                  aria-label={`View and book ${listing.title}`}
                  className="group grid w-full grid-cols-[auto_1fr_auto] items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-left transition hover:border-violet-300 hover:shadow-md sm:grid-cols-[140px_1fr_auto] dark:border-slate-800 dark:bg-slate-900"
                >
                  <span className="relative block h-20 w-20 overflow-hidden rounded-xl bg-slate-100 sm:h-24 sm:w-full dark:bg-slate-800">
                    {photo ? (
                      <SafeImage category="venues" src={String(photo)} alt={listing.title} loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover transition group-hover:scale-[1.03]" />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-2xl" aria-hidden="true">🏛️</span>
                    )}
                    <span className="absolute left-1 top-1 rounded-full bg-slate-950/80 px-2 py-0.5 text-[9px] font-black text-white">#{index + 1}</span>
                  </span>
                  <span className="min-w-0">
                    <span className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-1.5">
                      <span className="line-clamp-2 min-w-0 text-sm font-black leading-tight text-slate-900 dark:text-white">{listing.title}</span>
                      {listing.isVerified && (
                        <span className="shrink-0 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-black text-emerald-700">VERIFIED</span>
                      )}
                    </span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                      {area && <span className="inline-flex items-center gap-0.5"><MapPin className="h-3 w-3" />{area}</span>}
                      {listing.subcategory && <span>{listing.subcategory}</span>}
                      {capacity && <span>Up to {capacity} guests</span>}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-1.5">
                      {rating > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                          <Star className="h-3 w-3 fill-amber-400 text-amber-400" />{rating.toFixed(1)}
                        </span>
                      )}
                      {listing.reviewCount > 0 && <span className="text-[10px] text-slate-500">({listing.reviewCount} reviews)</span>}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    {price > 0 && (
                      <span className="flex items-baseline gap-1 whitespace-nowrap">
                        <span className="text-sm font-black text-slate-900 dark:text-white">
                          {currency}{price.toLocaleString('en-IN')}
                        </span>
                        {listing.priceUnit && (
                          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">{listing.priceUnit}</span>
                        )}
                      </span>
                    )}
                    {/* The whole row is the action, so the pill is a desktop-only
                        affordance; hiding it on phones keeps the venue name readable. */}
                    <span className="hidden items-center gap-1 rounded-lg bg-violet-700 px-2.5 py-1.5 text-[11px] font-bold text-white sm:inline-flex">
                      View venue <ArrowRight className="h-3 w-3" />
                    </span>
                  </span>
                </button>
              </article>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
