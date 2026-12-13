import React, { useEffect, useState } from 'react';
import { Check, MapPin, Navigation, ShieldCheck, X } from 'lucide-react';
import { useDeviceLocation } from '../hooks/useDeviceLocation';

/**
 * Post-login location step.
 *
 * The user gesture is required for the browser permission prompt; the label is
 * only stored on the device. Skipping keeps manual city selection available, so
 * this step never blocks the marketplace.
 */

interface LocationAccessStepProps {
  onDone: () => void;
  onSkip: () => void;
}

const LOCATION_KEY = 'bos_last_location_v1';

export default function LocationAccessStep({ onDone, onSkip }: LocationAccessStepProps) {
  const [requested, setRequested] = useState(false);
  const { point, error, loading } = useDeviceLocation(requested);

  useEffect(() => {
    if (!requested || !point) return;
    try {
      localStorage.setItem(LOCATION_KEY, JSON.stringify({
        latitude: point.latitude,
        longitude: point.longitude,
        accuracyMeters: point.accuracyMeters,
        capturedAt: point.capturedAt,
      }));
    } catch { /* ignore storage failures */ }
  }, [requested, point]);

  const enable = () => {
    setRequested(true);
  };

  return (
    <div
      className="fixed inset-0 z-[209] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="location-step-title"
      data-testid="location-access-step"
    >
      <div className="w-full max-w-md rounded-3xl bg-white p-6 text-center shadow-2xl">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-700">
          {point ? <Check className="h-7 w-7" /> : <MapPin className="h-7 w-7" />}
        </div>
        <h2 id="location-step-title" className="mt-4 text-xl font-extrabold text-slate-900">
          {point ? 'Location enabled' : 'Enable location'}
        </h2>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-600">
          {point
            ? 'We will show PGs, classes, stays and services near you. You can change your city any time.'
            : 'Allow BookOurSpace to use your device location once, so nearby spaces and accurate distances appear first.'}
        </p>

        {error && (
          <p role="alert" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
            {error === 'PERMISSION_DENIED'
              ? 'Location permission was blocked. You can still choose your city manually.'
              : error === 'UNSUPPORTED' || error === 'INSECURE_CONTEXT'
                ? 'Location is not available in this browser. You can continue with a manual city.'
                : 'We could not get a location fix. Try again or continue with a manual city.'}
          </p>
        )}

        {point && (
          <p className="mt-3 text-xs font-semibold text-emerald-700">
            {point.latitude.toFixed(3)}, {point.longitude.toFixed(3)}
            {point.accuracyMeters ? ` · ±${Math.round(point.accuracyMeters)} m` : ''}
          </p>
        )}

        <div className="mt-5 space-y-2">
          {!point && (
            <button
              type="button"
              onClick={enable}
              data-testid="enable-location"
              disabled={requested && loading}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 text-sm font-bold text-white transition hover:bg-indigo-800 disabled:opacity-60"
            >
              <Navigation className="h-4 w-4" />
              {requested && loading ? 'Locating…' : 'Enable location'}
            </button>
          )}
          {point && (
            <button
              type="button"
              onClick={onDone}
              data-testid="location-continue"
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 text-sm font-bold text-white transition hover:bg-indigo-800"
            >
              <Check className="h-4 w-4" /> Continue to search
            </button>
          )}
          <button
            type="button"
            onClick={onSkip}
            data-testid="location-skip"
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <X className="h-4 w-4" /> Not now — choose my city manually
          </button>
        </div>
        <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5" /> Your location stays on this device.
        </p>
      </div>
    </div>
  );
}
