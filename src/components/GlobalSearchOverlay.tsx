import React, { useEffect, useRef } from 'react';
import { ArrowLeft, Search, X } from 'lucide-react';
import SafeImage from './SafeImage';
import type { MarketplaceListing } from '../types/marketplace';

interface GlobalSearchOverlayProps {
  isOpen: boolean;
  query: string;
  listings: MarketplaceListing[];
  onQueryChange: (query: string) => void;
  onClose: () => void;
  onSelectListing: (listing: MarketplaceListing) => void;
}

function priceLabel(listing: MarketplaceListing): string {
  const symbol = listing.currency === 'INR' || !listing.currency ? '₹' : `${listing.currency} `;
  return `${symbol}${listing.price}${listing.priceUnit ? ` ${listing.priceUnit}` : ''}`;
}

/**
 * App-style search: opening the header search shows only matching listings and
 * hides the rest of the page. The page underneath is not unmounted, so closing
 * the overlay returns the user exactly where they were; selecting a result
 * closes the overlay before opening the listing.
 */
export function GlobalSearchOverlay({
  isOpen,
  query,
  listings,
  onQueryChange,
  onClose,
  onSelectListing,
}: GlobalSearchOverlayProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  const trimmed = query.trim();
  const showResults = trimmed.length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search results"
      className="fixed inset-0 z-[330] flex flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-white"
    >
      <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-slate-200 bg-white px-3 py-3 dark:border-slate-800 dark:bg-slate-950 sm:px-4">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close search"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6D28D9] dark:text-purple-400" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Search PGs, classes, halls, services, stay, movies..."
            aria-label="Search BookOurSpace"
            className="w-full rounded-full border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-9 text-sm font-semibold outline-hidden focus:border-[#6D28D9] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
          {query && (
            <button
              type="button"
              onClick={() => onQueryChange('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-4">
        <div className="mx-auto max-w-3xl">
          {showResults ? (
            <p className="mb-3 text-xs font-bold text-slate-500 dark:text-slate-400">
              {listings.length} result{listings.length === 1 ? '' : 's'} for “{trimmed}”
            </p>
          ) : (
            <p className="mb-3 text-xs font-bold text-slate-500 dark:text-slate-400">
              Type a name, service, area or city to search every listing.
            </p>
          )}

          {showResults && listings.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
              <p className="text-sm font-black text-slate-700 dark:text-slate-200">No matching listings found</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Try another keyword, area or city.</p>
            </div>
          ) : (
            <ul className="space-y-2">
              {listings.map((listing) => (
                <li key={listing.id}>
                  <button
                    type="button"
                    onClick={() => onSelectListing(listing)}
                    className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-left transition hover:border-[#6D28D9] dark:border-slate-800 dark:bg-slate-900 dark:hover:border-purple-500"
                  >
                    <SafeImage
                      src={listing.images[0]}
                      alt={listing.title}
                      className="h-16 w-16 shrink-0 rounded-xl object-cover"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-black">{listing.title}</span>
                      <span className="mt-0.5 block truncate text-xs text-slate-500 dark:text-slate-400">
                        {listing.providerName} · {listing.location.area}, {listing.location.city}
                      </span>
                      <span className="mt-1 block text-xs font-bold text-[#6D28D9] dark:text-purple-300">
                        {priceLabel(listing)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
