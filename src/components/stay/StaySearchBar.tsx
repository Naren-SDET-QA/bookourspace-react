import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { debounceMsForQuery, searchIndiaLocations, type IndiaLocationSuggestion } from '../../lib/indiaLocationSearch';
import { localDateInputValue } from '../../lib/stayFilters';
import { addLocalIsoDays, applyStayCheckIn, applyStayCheckOut, stayDateRangeMessage } from '../../lib/bookingDateLimits';

export interface StaySearchValue {
  destination: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  petsAllowed: boolean;
}

function GuestStepper({
  label,
  hint,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div>
        <p className="text-sm font-semibold">{label}</p>
        <p className="text-xs text-[#717171] dark:text-slate-400">{hint}</p>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, value - 1))}
          aria-label={`Decrease ${label}`}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-[#b0b0b0] text-lg disabled:opacity-30 dark:border-slate-600"
        >
          −
        </button>
        <span className="w-5 text-center text-sm font-semibold" aria-live="polite">{value}</span>
        <button
          type="button"
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
          aria-label={`Increase ${label}`}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-[#b0b0b0] text-lg disabled:opacity-30 dark:border-slate-600"
        >
          +
        </button>
      </div>
    </div>
  );
}

export function StaySearchBar({
  onSearch,
  busy,
  initial,
}: {
  onSearch: (value: StaySearchValue) => void;
  busy: boolean;
  initial: StaySearchValue;
}) {
  const today = useMemo(() => localDateInputValue(), []);
  const [where, setWhere] = useState(initial.destination);
  const [checkIn, setCheckIn] = useState(initial.checkIn);
  const [checkOut, setCheckOut] = useState(initial.checkOut);
  const [adults, setAdults] = useState(Math.max(1, initial.guests));
  const [children, setChildren] = useState(0);
  const [infants, setInfants] = useState(0);
  const [pets, setPets] = useState(initial.petsAllowed);
  const [whoOpen, setWhoOpen] = useState(false);
  const [whereOpen, setWhereOpen] = useState(false);
  const [whereHits, setWhereHits] = useState<IndiaLocationSuggestion[]>([]);
  const whoRef = useRef<HTMLDivElement>(null);
  const whereRef = useRef<HTMLLabelElement>(null);

  const [dateHint, setDateHint] = useState('');

  useEffect(() => {
    setWhere(initial.destination);
  }, [initial.destination]);

  useEffect(() => {
    setCheckIn(initial.checkIn);
    setCheckOut(initial.checkOut);
    setDateHint(initial.checkIn || initial.checkOut ? stayDateRangeMessage(initial.checkIn, initial.checkOut) : '');
  }, [initial.checkIn, initial.checkOut]);

  useEffect(() => {
    setAdults(Math.max(1, initial.guests));
    setPets(initial.petsAllowed);
  }, [initial.guests, initial.petsAllowed]);

  useEffect(() => {
    const needle = where.trim();
    if (!needle) {
      setWhereHits([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        setWhereHits(await searchIndiaLocations(needle, controller.signal));
      } catch (error) {
        if ((error as { name?: string })?.name !== 'AbortError') setWhereHits([]);
      }
    }, debounceMsForQuery(needle));
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [where]);

  useEffect(() => {
    if (!whoOpen) return;
    const onDoc = (event: MouseEvent) => {
      if (whoRef.current && !whoRef.current.contains(event.target as Node)) setWhoOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [whoOpen]);

  const guestCount = adults + children;
  const whoLabel = [
    `${guestCount} guest${guestCount === 1 ? '' : 's'}`,
    infants ? `${infants} infant${infants === 1 ? '' : 's'}` : '',
    pets ? 'pets' : '',
  ].filter(Boolean).join(', ');

  const submit = (nextCheckIn = checkIn, nextCheckOut = checkOut) => {
    if (nextCheckIn || nextCheckOut) {
      const error = stayDateRangeMessage(nextCheckIn, nextCheckOut);
      if (error) {
        setDateHint(error);
        return;
      }
    }
    setDateHint('');
    onSearch({
      destination: where.trim(),
      checkIn: nextCheckIn,
      checkOut: nextCheckOut,
      guests: Math.max(1, guestCount),
      petsAllowed: pets,
    });
    setWhoOpen(false);
  };

  return (
    <div className="w-full">
    <form
      role="search"
      aria-label="Search stays by destination, dates and guests"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="grid w-full grid-cols-2 gap-0 overflow-visible rounded-2xl border border-[#dddddd] bg-white shadow-sm transition hover:shadow-md sm:h-16 sm:grid-cols-[minmax(0,1fr)_100px_100px_112px_44px] sm:items-center sm:rounded-full dark:border-slate-700 dark:bg-slate-900"
    >
      <label ref={whereRef} className="relative col-span-2 flex min-w-0 cursor-pointer flex-col justify-center px-4 py-2.5 sm:col-auto sm:h-full sm:flex-1 sm:rounded-l-full sm:px-6 sm:py-0 sm:hover:bg-[#f7f7f7] dark:sm:hover:bg-slate-800">
        <span className="block text-[11px] font-bold text-[#222222] dark:text-slate-100">Where</span>
        <input
          value={where}
          onChange={(event) => {
            setWhere(event.target.value);
            setWhereOpen(true);
          }}
          onFocus={() => setWhereOpen(true)}
          placeholder="City, village or PIN"
          autoComplete="off"
          aria-label="Destination"
          className="h-5 w-full bg-transparent text-sm text-[#222222] outline-none placeholder:text-[#717171] dark:text-slate-100 dark:placeholder:text-slate-400"
        />
        {whereOpen && whereHits.length > 0 && (
          <ul className="absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-auto rounded-2xl border border-[#dddddd] bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
            {whereHits.map((hit) => (
              <li key={`${hit.kind}|${hit.name}|${hit.state}|${hit.pincode ?? ''}`}>
                <button
                  type="button"
                  onClick={() => {
                    setWhere(hit.name);
                    setWhereOpen(false);
                    onSearch({
                      destination: hit.name,
                      checkIn,
                      checkOut,
                      guests: Math.max(1, guestCount),
                      petsAllowed: pets,
                    });
                  }}
                  className="flex w-full flex-col px-4 py-2 text-left hover:bg-[#f7f7f7] dark:hover:bg-slate-800"
                >
                  <span className="text-sm font-semibold text-[#222222] dark:text-slate-100">{hit.name}</span>
                  <span className="text-[11px] text-[#717171] dark:text-slate-400">{hit.label}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </label>
      <span className="hidden h-8 w-px shrink-0 bg-[#dddddd] dark:bg-slate-700" aria-hidden="true" />
      <label className="min-w-0 cursor-pointer border-t border-[#ebebeb] px-4 py-2.5 sm:flex sm:h-full sm:flex-col sm:justify-center sm:border-t-0 sm:px-4 sm:py-0 sm:hover:bg-[#f7f7f7] dark:border-slate-800 dark:sm:hover:bg-slate-800">
        <span className="block text-[11px] font-bold text-[#222222] dark:text-slate-100">Check in</span>
        <input
          type="date"
          value={checkIn}
          min={today}
          onChange={(event) => {
            const previousOut = checkOut;
            const next = applyStayCheckIn(event.target.value, checkOut, today);
            setCheckIn(next.checkIn);
            setCheckOut(next.checkOut);
            const reversed = Boolean(event.target.value && previousOut && previousOut <= event.target.value);
            setDateHint(reversed ? 'Check-out must be after check-in. Checkout was moved to the next day.' : '');
            if (next.checkIn && next.checkOut) submit(next.checkIn, next.checkOut);
          }}
          aria-label="Check-in date"
          className="w-full bg-transparent text-sm text-[#222222] outline-none dark:text-slate-200"
        />
      </label>
      <span className="hidden h-8 w-px shrink-0 bg-[#dddddd] dark:bg-slate-700" aria-hidden="true" />
      <label className="min-w-0 cursor-pointer border-t border-l border-[#ebebeb] px-4 py-2.5 sm:flex sm:h-full sm:flex-col sm:justify-center sm:border-t-0 sm:border-l-0 sm:px-4 sm:py-0 sm:hover:bg-[#f7f7f7] dark:border-slate-800 dark:sm:hover:bg-slate-800">
        <span className="block text-[11px] font-bold text-[#222222] dark:text-slate-100">Check out</span>
        <input
          type="date"
          value={checkOut}
          min={checkIn ? addLocalIsoDays(checkIn, 1) : addLocalIsoDays(today, 1)}
          onChange={(event) => {
            const raw = event.target.value;
            const next = applyStayCheckOut(checkIn, raw, today);
            setCheckIn(next.checkIn);
            setCheckOut(next.checkOut);
            const reversed = Boolean(raw && checkIn && raw <= checkIn);
            setDateHint(reversed ? 'Check-out must be after check-in. Checkout was moved to the next day.' : '');
            if (next.checkIn && next.checkOut) submit(next.checkIn, next.checkOut);
          }}
          aria-label="Check-out date"
          className="w-full bg-transparent text-sm text-[#222222] outline-none dark:text-slate-200"
        />
      </label>
      <span className="hidden h-8 w-px shrink-0 bg-[#dddddd] dark:bg-slate-700" aria-hidden="true" />
      <div ref={whoRef} className="relative col-span-1 min-w-0 border-t border-[#ebebeb] px-4 py-2.5 sm:h-full sm:border-t-0 sm:px-4 sm:py-0 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setWhoOpen((open) => !open)}
          aria-expanded={whoOpen}
          aria-haspopup="dialog"
          aria-label={`Guests, currently ${whoLabel}`}
          className="flex h-full w-full flex-col justify-center text-left"
        >
          <span className="block text-[11px] font-bold text-[#222222] dark:text-slate-100">Who</span>
          <span className="truncate text-sm text-[#222222] dark:text-slate-200">{whoLabel}</span>
        </button>
        {whoOpen && (
          <div className="absolute right-0 z-40 mt-3 w-[min(92vw,340px)] rounded-3xl border border-[#ebebeb] bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900" role="dialog" aria-label="Guests">
            <GuestStepper label="Adults" hint="Ages 13+" value={adults} min={1} max={16} onChange={setAdults} />
            <GuestStepper label="Children" hint="Ages 2–12" value={children} min={0} max={8} onChange={setChildren} />
            <GuestStepper label="Infants" hint="Under 2 — not counted as guests" value={infants} min={0} max={5} onChange={setInfants} />
            <div className="flex items-center justify-between border-t border-[#ebebeb] pt-3 dark:border-slate-800">
              <div>
                <p className="text-sm font-semibold">Pets</p>
                <p className="text-xs text-[#717171] dark:text-slate-400">Filters stays that allow pets</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Pets"
                aria-checked={pets}
                onClick={() => setPets((value) => !value)}
                className={`relative h-6 w-11 rounded-full transition ${pets ? 'bg-[#222222] dark:bg-white' : 'bg-[#b0b0b0]'}`}
              >
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all dark:bg-slate-900 ${pets ? 'left-[22px]' : 'left-0.5'}`} />
              </button>
            </div>
          </div>
        )}
      </div>
      <button
        type="submit"
        disabled={busy}
        className="col-span-1 m-2 flex h-11 items-center justify-center gap-2 rounded-xl bg-[#f97316] px-3 text-sm font-semibold text-white transition hover:bg-[#ea580c] disabled:opacity-60 sm:h-12 sm:w-12 sm:rounded-full sm:px-0"
      >
        <Search className="h-4 w-4" aria-hidden="true" />
        <span className="sm:hidden">Search</span>
        <span className="sr-only">Search</span>
      </button>
    </form>
    {dateHint ? (
      <p role="alert" className="mt-2 px-1 text-[12px] font-medium text-rose-600 dark:text-rose-400">
        {dateHint}
      </p>
    ) : null}
    </div>
  );
}
