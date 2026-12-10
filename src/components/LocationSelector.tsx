import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import {
  MapPin, Search, LocateFixed, X, ChevronRight, ChevronLeft, Clock,
  Building2, Map, Check, WifiOff, Navigation, Landmark,
} from 'lucide-react';
import {
  debounceMsForQuery,
  loadIndiaLocationDistricts,
  loadIndiaLocationHome,
  searchIndiaLocations,
  type IndiaLocationSuggestion,
  type IndiaDistrictSuggestion,
  type IndiaStateSuggestion,
} from '../lib/indiaLocationSearch';
import {
  fetchExternalLocationSuggestions,
  nearestCatalogLocation,
  resolveExternalLocation,
  searchLocationPage,
  type ExternalLocationSuggestion,
  type IndiaLocationOption,
} from '../lib/locationSearch';
import { getNativePosition } from '../lib/nativeLocation';
import type { NativeLocationDiagnostic } from '../lib/nativeLocationPermission';
import { isOpenLocationFilter } from '../lib/locationCityFilter';
import {
  BrowserGeolocationError,
  gpsUserMessage,
  readBrowserPosition,
  takePendingBrowserPosition,
  type BrowserCoordinates,
} from '../lib/browserGeolocation';
import { areasForCity, cityAreaCatalog } from '../data/filterOptions';

export interface SelectedLocation {
  city: string;
  area?: string;
  state?: string;
  district?: string;
  pincode?: string;
  kind?: string;
  label?: string;
  lat?: number;
  lng?: number;
  source?: 'external' | 'catalog' | 'recent' | 'directory' | 'curated' | 'geocode' | string;
}

interface LocationSelectorProps {
  open: boolean;
  onClose: () => void;
  selected?: SelectedLocation | null;
  onSelect: (loc: SelectedLocation) => void;
  /** Run GPS as soon as the sheet opens (header “Use current location”). */
  autoDetectGps?: boolean;
}

const RECENT_KEY = 'bos_recent_locations';
const SELECTED_KEY = 'bos_selected_location';

/** Shared All Cities reset — listings stay available across every module. */
export const ALL_CITIES_LOCATION: SelectedLocation = {
  city: 'All Cities',
  area: 'all',
  label: 'All Cities',
  kind: 'all',
  source: 'catalog',
};

function locationLabel(loc: { name: string; district?: string; state: string }): string {
  return loc.name === loc.district ? `${loc.name}, ${loc.state}` : `${loc.name}, ${loc.district || loc.name}, ${loc.state}`;
}

function locationKey(loc: { name: string; state: string; district?: string }): string {
  return `${loc.name}|${loc.state}|${loc.district || ''}`.toLocaleLowerCase('en-IN');
}

export function loadPersistedLocation(): SelectedLocation | null {
  try {
    const raw = localStorage.getItem(SELECTED_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SelectedLocation;
    return parsed && typeof parsed.city === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

export function persistLocation(loc: SelectedLocation | null) {
  try {
    if (!loc) {
      localStorage.removeItem(SELECTED_KEY);
      return;
    }
    localStorage.setItem(SELECTED_KEY, JSON.stringify(loc));
  } catch {
    /* storage unavailable — ignore */
  }
}

function loadRecent(): SelectedLocation[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
  } catch {
    return [];
  }
}

function pushRecent(loc: SelectedLocation) {
  try {
    const key = `${loc.city}|${loc.area ?? ''}`.toLowerCase();
    const next = [loc, ...loadRecent().filter((r) => `${r.city}|${r.area ?? ''}`.toLowerCase() !== key)].slice(0, 6);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

export function LocationSelector({ open, onClose, selected, onSelect, autoDetectGps = false }: LocationSelectorProps) {
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'home' | 'districts' | 'cities' | 'areas'>('home');
  const [pendingCity, setPendingCity] = useState<IndiaLocationOption | null>(null);
  const [activeState, setActiveState] = useState<string | null>(null);
  const [activeDistrict, setActiveDistrict] = useState<string | null>(null);
  const [gps, setGps] = useState<'idle' | 'locating' | 'denied' | 'unsupported' | 'insecure' | 'error'>('idle');
  const autoDetectStarted = useRef(false);
  const [recent, setRecent] = useState<SelectedLocation[]>([]);
  const [offline, setOffline] = useState(typeof navigator !== 'undefined' && navigator.onLine === false);
  const [results, setResults] = useState<IndiaLocationSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [catalogPlaces, setCatalogPlaces] = useState<IndiaLocationSuggestion[]>([]);
  const [catalogOffset, setCatalogOffset] = useState<number | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [states, setStates] = useState<IndiaStateSuggestion[]>([]);
  const [districts, setDistricts] = useState<IndiaDistrictSuggestion[]>([]);
  const [popular, setPopular] = useState<IndiaLocationOption[]>([]);
  const [browseLoading, setBrowseLoading] = useState(false);
  const [externalPlaces, setExternalPlaces] = useState<ExternalLocationSuggestion[]>([]);
  const [externalLoading, setExternalLoading] = useState(false);
  const [externalError, setExternalError] = useState('');
  const externalSessionToken = useRef<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setView('home');
    setPendingCity(null);
    setActiveState(null);
    setActiveDistrict(null);
    setGps('idle');
    setRecent(loadRecent());
    setOffline(typeof navigator !== 'undefined' && navigator.onLine === false);
    setExternalPlaces([]);
    setExternalError('');
    externalSessionToken.current = null;
    let cancelled = false;
    setBrowseLoading(true);
    loadIndiaLocationHome().then(({ states: nextStates, popular: nextPopular }) => {
      if (cancelled) return;
      setStates(nextStates);
      setPopular(nextPopular);
    }).catch(() => {
      if (!cancelled) { setStates([]); setPopular([]); }
    }).finally(() => { if (!cancelled) setBrowseLoading(false); });
    const t = setTimeout(() => inputRef.current?.focus(), 120);
    return () => { cancelled = true; clearTimeout(t); };
  }, [open]);

  useEffect(() => {
    if (!open || view !== 'districts' || !activeState) { setDistricts([]); return; }
    let cancelled = false;
    setBrowseLoading(true);
    loadIndiaLocationDistricts(activeState).then((items) => {
      if (!cancelled) setDistricts(items);
    }).catch(() => { if (!cancelled) setDistricts([]); })
      .finally(() => { if (!cancelled) setBrowseLoading(false); });
    return () => { cancelled = true; };
  }, [open, view, activeState]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const needle = query.trim();
    setExternalPlaces([]);
    setExternalError('');
    externalSessionToken.current = null;
    if (!needle) {
      setResults([]);
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const hits = await searchIndiaLocations(needle, controller.signal);
        setResults(hits);
      } catch (error) {
        if ((error as { name?: string })?.name !== 'AbortError') setResults([]);
      } finally {
        setSearching(false);
      }
    }, debounceMsForQuery(needle));
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, query]);

  useEffect(() => {
    if (!open || view !== 'cities' || !activeState || !activeDistrict) {
      setCatalogPlaces([]);
      setCatalogOffset(null);
      return;
    }
    let cancelled = false;
    setCatalogLoading(true);
    searchLocationPage({ state: activeState, district: activeDistrict, offset: 0 })
      .then((page) => {
        if (cancelled) return;
        setCatalogPlaces(page.locations.map((loc) => ({
          kind: loc.type,
          name: loc.name,
          state: loc.state,
          district: loc.district,
          mandal: '',
          pincode: null,
          lat: loc.lat,
          lng: loc.lng,
          label: locationLabel(loc),
          aliases: loc.aliases ?? [],
          source: 'directory' as const,
        })));
        setCatalogOffset(page.nextOffset);
      })
      .catch(() => {
        if (!cancelled) {
          setCatalogPlaces([]);
          setCatalogOffset(null);
        }
      })
      .finally(() => {
        if (!cancelled) setCatalogLoading(false);
      });
    return () => { cancelled = true; };
  }, [open, view, activeState, activeDistrict]);

  const stateObj = useMemo(() => states.find((s) => s.name === activeState) ?? null, [states, activeState]);
  const districtObj = useMemo(() => districts.find((d) => d.name === activeDistrict) ?? null, [districts, activeDistrict]);

  const choose = (loc: Pick<IndiaLocationOption, 'name' | 'state' | 'district' | 'type' | 'lat' | 'lng'>, area?: string) => {
    const areaName = area && area !== loc.name ? area : undefined;
    const payload: SelectedLocation = {
      city: loc.name,
      area: areaName ?? loc.name,
      state: loc.state,
      district: loc.district,
      kind: loc.type,
      label: areaName ? `${loc.name} · ${areaName}` : locationLabel(loc),
      lat: loc.lat ?? undefined,
      lng: loc.lng ?? undefined,
      source: 'catalog',
    };
    pushRecent(payload);
    onSelect(payload);
    onClose();
  };

  const openCityAreas = (loc: IndiaLocationOption) => {
    const areas = areasForCity(loc.name);
    if (areas.length === 0) {
      choose(loc);
      return;
    }
    setPendingCity(loc);
    setQuery('');
    setView('areas');
  };

  const chooseCityArea = (city: string, area?: string) => {
    const payload: SelectedLocation = {
      city,
      area: area || city,
      label: area && area !== city ? `${city} · ${area}` : city,
      kind: area ? 'area' : 'city',
      source: 'curated',
    };
    pushRecent(payload);
    onSelect(payload);
    onClose();
  };

  const areaHits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return Object.entries(cityAreaCatalog)
      .flatMap(([city, areas]) =>
        areas
          .filter((area) => area.toLowerCase().includes(q) || city.toLowerCase().includes(q))
          .map((area) => ({ city, area })),
      )
      .slice(0, 8);
  }, [query]);

  const chooseSuggestion = (hit: IndiaLocationSuggestion) => {
    const city = hit.kind === 'state' || hit.kind === 'district' ? hit.name : hit.name;
    const payload: SelectedLocation = {
      city,
      area: hit.kind === 'village' || hit.kind === 'town' || hit.kind === 'mandal' ? hit.name : city,
      state: hit.state,
      district: hit.district || hit.name,
      pincode: hit.pincode || undefined,
      kind: hit.kind,
      label: hit.label,
      lat: hit.lat ?? undefined,
      lng: hit.lng ?? undefined,
      source: hit.source,
    };
    pushRecent(payload);
    onSelect(payload);
    onClose();
  };

  const searchExternalPlaces = async () => {
    const input = query.trim();
    if (input.length < 3 || externalLoading) return;
    const token = typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
          const r = crypto.getRandomValues(new Uint8Array(1))[0] & 15;
          return (c === 'x' ? r : (r & 3) | 8).toString(16);
        });
    externalSessionToken.current = token;
    setExternalError('');
    setExternalLoading(true);
    try {
      setExternalPlaces(await fetchExternalLocationSuggestions(input, token));
    } catch {
      setExternalPlaces([]);
      setExternalError('Google Maps search is unavailable right now. Try again later.');
    } finally {
      setExternalLoading(false);
    }
  };

  const chooseExternalPlace = async (place: ExternalLocationSuggestion) => {
    const token = externalSessionToken.current;
    if (!token) return;
    setExternalLoading(true);
    try {
      const location = await resolveExternalLocation(place.placeId, token);
      const payload: SelectedLocation = {
        city: location.city,
        area: location.area,
        state: location.state,
        label: `${location.label} · Google Maps`,
        lat: location.lat,
        lng: location.lng,
        source: 'external',
      };
      externalSessionToken.current = null;
      setExternalPlaces([]);
      onSelect(payload);
      onClose();
    } catch {
      externalSessionToken.current = null;
      setExternalError('That place could not be selected. Search again.');
    } finally {
      setExternalLoading(false);
    }
  };

  const loadMoreCatalog = async () => {
    if (catalogOffset == null || !activeState || !activeDistrict || catalogLoading) return;
    setCatalogLoading(true);
    try {
      const page = await searchLocationPage({ state: activeState, district: activeDistrict, offset: catalogOffset });
      setCatalogPlaces((current) => {
        const seen = new Set(current.map((item) => `${item.name}|${item.district}|${item.state}`.toLowerCase()));
        const extra = page.locations.flatMap((loc) => {
          const key = `${loc.name}|${loc.district}|${loc.state}`.toLowerCase();
          if (seen.has(key)) return [];
          seen.add(key);
          return [{
            kind: loc.type,
            name: loc.name,
            state: loc.state,
            district: loc.district,
            mandal: '',
            pincode: null,
            lat: loc.lat,
            lng: loc.lng,
            label: locationLabel(loc),
            aliases: loc.aliases ?? [],
            source: 'directory' as const,
          }];
        });
        return [...current, ...extra];
      });
      setCatalogOffset(page.nextOffset);
    } catch {
      setCatalogOffset(null);
    } finally {
      setCatalogLoading(false);
    }
  };

  const chooseRecent = (r: SelectedLocation) => {
    pushRecent(r);
    onSelect(r);
    onClose();
  };

  const resetToAllCities = () => {
    persistLocation(null);
    onSelect(ALL_CITIES_LOCATION);
    onClose();
  };

  const showingAllCities = isOpenLocationFilter(selected?.city) && !selected?.pincode;

  const detect = async () => {
    if (Capacitor.isNativePlatform()) {
      setGps('locating');
      const detectionStartedAt = Date.now();
      const onDiagnostic = (event: NativeLocationDiagnostic) => {
        // Only stage, duration and native error code are emitted. Coordinates,
        // city and plugin message are never logged in any build.
        console.info('[native-location]', JSON.stringify(event));
      };
      try {
        const position = await getNativePosition(
          (options) => Geolocation.getCurrentPosition(options),
          () => Geolocation.requestPermissions({ permissions: ['coarseLocation'] }),
          () => Geolocation.checkPermissions(),
          onDiagnostic,
        );
        const { latitude, longitude } = position.coords;
        if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
          throw new Error('LOCATION_INVALID_COORDINATES');
        }
        setGps('idle');
        const nearest = await nearestCatalogLocation(latitude, longitude);
        choose({ name: nearest.name, state: nearest.state, district: nearest.district, type: nearest.type, lat: nearest.lat, lng: nearest.lng });
      } catch (error) {
        const errorCode = typeof error === 'object' && error !== null && 'code' in error
          ? (error as { code?: unknown }).code
          : undefined;
        const safeCode = typeof errorCode === 'string' || typeof errorCode === 'number' ? String(errorCode) : undefined;
        console.info('[native-location]', JSON.stringify({
          stage: 'position-read', outcome: 'error', durationMs: Date.now() - detectionStartedAt, ...(safeCode ? { errorCode: safeCode } : {}),
        }));
        const message = error instanceof Error ? error.message : '';
        setGps(safeCode === 'OS-PLUG-GLOC-0003' || message === 'LOCATION_PERMISSION_DENIED' ? 'denied' : 'error');
      }
      return;
    }

    void applyBrowserGps();
  };

  const applyBrowserGps = async (existing?: Promise<BrowserCoordinates> | null) => {
    setGps('locating');
    try {
      const position = await (existing ?? readBrowserPosition());
      try {
        const nearest = await nearestCatalogLocation(position.latitude, position.longitude);
        setGps('idle');
        const cityName = nearest.type === 'city' || nearest.type === 'district' ? nearest.name : (nearest.district || nearest.name);
        choose({
          name: cityName,
          state: nearest.state,
          district: nearest.district,
          type: 'city',
          lat: position.latitude,
          lng: position.longitude,
        });
      } catch {
        setGps('idle');
        const payload: SelectedLocation = {
          city: 'All Cities',
          area: `${position.latitude.toFixed(5)}, ${position.longitude.toFixed(5)}`,
          label: `GPS · ${position.latitude.toFixed(5)}, ${position.longitude.toFixed(5)}`,
          lat: position.latitude,
          lng: position.longitude,
          kind: 'geocode',
          source: 'geocode',
        };
        pushRecent(payload);
        onSelect(payload);
        onClose();
      }
    } catch (caught) {
      const code = caught instanceof BrowserGeolocationError ? caught.code : '';
      if (code === 'PERMISSION_DENIED') setGps('denied');
      else if (code === 'UNSUPPORTED') setGps('unsupported');
      else if (code === 'INSECURE_CONTEXT') setGps('insecure');
      else setGps('error');
    }
  };

  useEffect(() => {
    if (!open) {
      autoDetectStarted.current = false;
      return;
    }
    if (!autoDetectGps || autoDetectStarted.current) return;
    autoDetectStarted.current = true;
    void applyBrowserGps(takePendingBrowserPosition());
  }, [open, autoDetectGps]);

  if (!open) return null;

  const isSelected = (city: string, area?: string) =>
    selected?.city?.toLowerCase() === city.toLowerCase() &&
    (area ? (selected?.area ?? '').toLowerCase() === area.toLowerCase() : true);

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Select your location"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-h-[88vh] sm:max-w-lg sm:rounded-3xl"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <div className="relative bg-gradient-to-r from-[#5B21B6] to-[#7C3AED] px-5 pb-4 pt-5 text-white">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-purple-200">BookOurSpace</p>
              <h2 className="mt-0.5 text-[18px] font-black leading-tight">Select your location</h2>
              <p className="mt-0.5 text-[11px] text-purple-100">City first, then area — e.g. Hyderabad → Kukatpally.</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close location selector"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Search */}
        <div className="border-b border-slate-100 px-4 py-3">
          <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 focus-within:border-[#7C3AED] focus-within:ring-2 focus-within:ring-purple-500/20">
            <Search className="h-4 w-4 shrink-0 text-[#7C3AED]" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search city, area, PIN or village…"
              aria-label="Search city, area, PIN or village"
              inputMode="search"
              className="min-w-0 flex-1 bg-transparent text-[13px] font-semibold text-slate-900 outline-none placeholder:font-medium placeholder:text-slate-400"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label="Clear search" className="rounded-full p-0.5 text-slate-400 hover:text-slate-700">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {offline && (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2 py-1 text-[10.5px] font-semibold text-amber-700">
              <WifiOff className="h-3 w-3" /> Offline — only recently loaded locations are available.
            </p>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {/* Search results */}
          {query.trim() && view !== 'areas' ? (
            <div>
              {areaHits.length > 0 && (
                <div className="mb-3">
                  <h3 className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">Areas</h3>
                  <ul className="space-y-0.5">
                    {areaHits.map(({ city, area }) => (
                      <li key={`${city}-${area}`}>
                        <button
                          type="button"
                          onClick={() => chooseCityArea(city, area)}
                          className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition hover:bg-purple-50"
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-100 text-[#7C3AED]">
                            <MapPin className="h-4 w-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-bold text-slate-900">{area.replace(' / ', ' · ')}</span>
                            <span className="block truncate text-[10.5px] text-slate-500">{city}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {searching && results.length === 0 && areaHits.length === 0 ? (
                <p className="px-2 py-6 text-center text-[12px] font-semibold text-slate-500">Searching India locations…</p>
              ) : results.length === 0 && areaHits.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-8 text-center">
                  <MapPin className="mx-auto h-6 w-6 text-[#7C3AED]" />
                  <p className="mt-2 text-[13px] font-bold text-slate-800">No location found for “{query.trim()}”</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">Try a nearby city, district, village or 6-digit PIN.</p>
                  {query.trim().length >= 3 && (
                    <button type="button" onClick={() => { void searchExternalPlaces(); }} disabled={externalLoading}
                      className="mt-3 rounded-full border border-slate-300 bg-white px-4 py-1.5 text-[11.5px] font-bold text-slate-700 disabled:opacity-60">
                      {externalLoading ? 'Searching…' : 'Search beyond catalog with Google Maps'}
                    </button>
                  )}
                  {externalError && <p role="status" className="mt-2 text-[11px] font-semibold text-rose-600">{externalError}</p>}
                  <button type="button" onClick={() => setQuery('')} className="mt-3 rounded-full bg-[#7C3AED] px-4 py-1.5 text-[11.5px] font-bold text-white">
                    Browse states
                  </button>
                </div>
              ) : (
                <ul className="space-y-0.5">
                  {results.map((loc) => (
                    <li key={`${loc.kind}|${loc.name}|${loc.state}|${loc.district}|${loc.pincode ?? ''}`}>
                      <button
                        type="button"
                        onClick={() => chooseSuggestion(loc)}
                        className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition hover:bg-purple-50"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-100 text-[#7C3AED]">
                          <MapPin className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-bold text-slate-900">{loc.name}</span>
                          <span className="block truncate text-[10.5px] text-slate-500">{loc.label}</span>
                        </span>
                        {isSelected(loc.name) && <Check className="h-4 w-4 shrink-0 text-emerald-500" />}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {externalPlaces.length > 0 && (
                <div className="mt-3 border-t border-slate-100 pt-2">
                  <p translate="no" className="px-2 pb-1 whitespace-nowrap text-xs font-normal text-[#5e5e5e]">Google Maps</p>
                  <ul className="space-y-0.5">
                    {externalPlaces.map((place) => (
                      <li key={place.placeId}>
                        <button type="button" disabled={externalLoading} onClick={() => { void chooseExternalPlace(place); }}
                          className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition hover:bg-purple-50 disabled:opacity-60">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-100 text-[#7C3AED]"><MapPin className="h-4 w-4" /></span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-bold text-slate-900">{place.mainText}</span>
                            <span className="block truncate text-[10.5px] text-slate-500">{place.secondaryText || place.text}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : view === 'home' ? (
            <div className="space-y-5">
              {/* GPS */}
              <button
                type="button"
                onClick={detect}
                disabled={gps === 'locating'}
                className="flex w-full items-center gap-3 rounded-2xl border border-purple-200 bg-gradient-to-r from-purple-50 to-white px-3.5 py-3 text-left transition hover:border-[#7C3AED] hover:shadow-sm"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#5B21B6] to-[#7C3AED] text-white">
                  <LocateFixed className={`h-4 w-4 ${gps === 'locating' ? 'animate-spin' : ''}`} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-bold text-slate-900">
                    {gps === 'locating' ? 'Detecting your location…' : 'Use my current location'}
                  </span>
                  <span className="block text-[10.5px] text-slate-500">
                    {gps === 'denied'
                      ? gpsUserMessage('PERMISSION_DENIED')
                      : gps === 'unsupported'
                      ? gpsUserMessage('UNSUPPORTED')
                      : gps === 'insecure'
                      ? gpsUserMessage('INSECURE_CONTEXT')
                      : gps === 'error'
                      ? gpsUserMessage('POSITION_UNAVAILABLE')
                      : 'Uses GPS to find the nearest city.'}
                  </span>
                </span>
                <Navigation className="h-4 w-4 shrink-0 text-[#7C3AED]" />
              </button>
              {gps === 'denied' && (
                <p className="-mt-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[10.5px] font-semibold text-rose-600">
                  Allow location in device Settings to retry. You can always pick a city manually.
                </p>
              )}

              <button
                type="button"
                onClick={resetToAllCities}
                aria-label="Reset location to All Cities"
                className={`flex w-full items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition ${
                  showingAllCities
                    ? 'border-[#7C3AED] bg-purple-50 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-purple-300 hover:bg-purple-50/50'
                }`}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <Map className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-bold text-slate-900">All Cities</span>
                  <span className="block text-[10.5px] text-slate-500">Reset location — show available listings in every module.</span>
                </span>
                {showingAllCities && <Check className="h-4 w-4 shrink-0 text-emerald-500" />}
              </button>

              {/* Popular */}
              <div>
                <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">Popular cities</h3>
                <div className="grid grid-cols-4 gap-2">
                  {popular.map((loc) => (
                    <button
                      key={locationKey(loc)}
                      type="button"
                      onClick={() => openCityAreas(loc)}
                      className={`flex flex-col items-center gap-1.5 rounded-2xl border px-1.5 py-2.5 transition ${
                        isSelected(loc.name) ? 'border-[#7C3AED] bg-purple-50' : 'border-slate-200 bg-white hover:border-purple-300 hover:bg-purple-50/50'
                      }`}
                    >
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-100 text-[#7C3AED]">
                        <Building2 className="h-4 w-4" />
                      </span>
                      <span className="w-full truncate text-center text-[10px] font-bold text-slate-700">{loc.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Recent */}
              {recent.length > 0 && (
                <div>
                  <h3 className="mb-2 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    <Clock className="h-3 w-3" /> Recent
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {recent.map((r, i) => (
                      <button
                        key={`${r.city}-${r.area ?? ''}-${i}`}
                        type="button"
                        onClick={() => chooseRecent(r)}
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-purple-300 hover:text-[#7C3AED]"
                      >
                        <MapPin className="h-3 w-3 text-[#7C3AED]" />
                        {r.city}{r.area && r.area !== r.city ? ` · ${r.area}` : ''}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Browse by state */}
              <div>
                <h3 className="mb-2 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  <Map className="h-3 w-3" /> Browse by state
                </h3>
                <div className="grid grid-cols-2 gap-1.5">
                  {states.map((s) => (
                    <button
                      key={s.code || s.name}
                      type="button"
                      onClick={() => { setActiveState(s.name); setActiveDistrict(null); setView('districts'); }}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left transition hover:border-purple-300 hover:bg-purple-50/50"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[12px] font-bold text-slate-800">{s.name}</span>
                        <span className="block text-[9.5px] text-slate-400">{s.districts} districts</span>
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    </button>
                  ))}
                </div>
                {browseLoading && <p className="mt-2 text-center text-[11px] text-slate-500">Loading catalog…</p>}
              </div>
            </div>
          ) : view === 'areas' && pendingCity ? (
            <div>
              <button type="button" onClick={() => { setView('home'); setPendingCity(null); setQuery(''); }} className="mb-2 inline-flex items-center gap-1 text-[11.5px] font-bold text-[#7C3AED]">
                <ChevronLeft className="h-3.5 w-3.5" /> All cities
              </button>
              <h3 className="mb-1 text-[13px] font-black text-slate-900">{pendingCity.name} areas</h3>
              <p className="mb-3 text-[11px] text-slate-500">Pick an area like Kukatpally, or keep the whole city.</p>
              <button
                type="button"
                onClick={() => choose(pendingCity)}
                className="mb-3 flex w-full items-center justify-between rounded-xl border border-[#7C3AED] bg-purple-50 px-3 py-2.5 text-left"
              >
                <span>
                  <span className="block text-[13px] font-bold text-slate-900">All of {pendingCity.name}</span>
                  <span className="block text-[10.5px] text-slate-500">Show every area in this city</span>
                </span>
                <Check className="h-4 w-4 text-[#7C3AED]" />
              </button>
              <div className="flex flex-wrap gap-1.5">
                {areasForCity(pendingCity.name)
                  .filter((area) => !query.trim() || area.toLowerCase().includes(query.trim().toLowerCase()))
                  .map((area) => (
                    <button
                      key={area}
                      type="button"
                      onClick={() => choose(pendingCity, area)}
                      className={`rounded-full border px-3 py-1.5 text-[11.5px] font-bold ${
                        isSelected(pendingCity.name, area) ? 'border-[#7C3AED] bg-purple-50 text-[#5B21B6]' : 'border-slate-200 bg-white text-slate-700 hover:border-purple-300'
                      }`}
                    >
                      {area.replace(' / ', ' · ')}
                    </button>
                  ))}
              </div>
            </div>
          ) : view === 'districts' && stateObj ? (
            <div>
              <button type="button" onClick={() => { setView('home'); setActiveState(null); }} className="mb-2 inline-flex items-center gap-1 text-[11.5px] font-bold text-[#7C3AED]">
                <ChevronLeft className="h-3.5 w-3.5" /> All states
              </button>
              <h3 className="mb-2 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                <Landmark className="h-3 w-3" /> {stateObj.name} · districts
              </h3>
              <div className="grid grid-cols-2 gap-1.5">
                {districts.map((d) => (
                  <button
                    key={d.name}
                    type="button"
                    onClick={() => { setActiveDistrict(d.name); setView('cities'); }}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left transition hover:border-purple-300 hover:bg-purple-50/50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[12px] font-bold text-slate-800">{d.name}</span>
                      <span className="block text-[9.5px] text-slate-400">{d.locations} places</span>
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </button>
                ))}
              </div>
            </div>
          ) : view === 'cities' && stateObj && districtObj ? (
            <div>
              <button type="button" onClick={() => { setView('districts'); setActiveDistrict(null); }} className="mb-2 inline-flex items-center gap-1 text-[11.5px] font-bold text-[#7C3AED]">
                <ChevronLeft className="h-3.5 w-3.5" /> {stateObj.name} districts
              </button>
              <h3 className="mb-2 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                <MapPin className="h-3 w-3" /> {districtObj.name}
              </h3>
              <ul className="space-y-0.5">
                {catalogPlaces.map((place) => (
                  <li key={`catalog-${place.kind}-${place.name}-${place.mandal}`}>
                    <button
                      type="button"
                      onClick={() => chooseSuggestion(place)}
                      className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition hover:bg-purple-50"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-100 text-[#7C3AED]">
                        <MapPin className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-bold text-slate-900">{place.name}</span>
                        <span className="block truncate text-[10.5px] text-slate-500">{place.kind} · {place.state}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {catalogLoading && <p className="py-2 text-center text-[11px] text-slate-500">Loading places…</p>}
              {catalogOffset != null && (
                <button
                  type="button"
                  onClick={() => { void loadMoreCatalog(); }}
                  disabled={catalogLoading}
                  className="mt-2 w-full rounded-xl border border-slate-200 py-2 text-[12px] font-bold text-[#7C3AED]"
                >
                  {catalogLoading ? 'Loading places…' : 'Load more places'}
                </button>
              )}
            </div>
          ) : null}
        </div>

        <div className="border-t border-slate-100 px-4 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 truncate text-[10px] text-slate-400">
              {selected?.label ? `Current: ${selected.label}` : 'Location results are loaded as needed from the server'}
            </p>
            {!showingAllCities && (
              <button
                type="button"
                onClick={resetToAllCities}
                className="shrink-0 rounded-full border border-slate-200 px-2.5 py-1 text-[10px] font-bold text-[#7C3AED] hover:border-purple-300 hover:bg-purple-50"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
