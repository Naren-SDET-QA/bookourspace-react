import { useCallback, useEffect, useRef, useState } from 'react';
import { isValidCoordinate } from '../lib/deliveryTracking';
import type { TrackingPoint } from '../lib/deliveryTrackingClient';
import {
  beginBrowserPositionFromUserGesture,
  BrowserGeolocationError,
  readBrowserPosition,
  takePendingBrowserPosition,
} from '../lib/browserGeolocation';

export type DeviceLocationError = 'PERMISSION_DENIED' | 'POSITION_UNAVAILABLE' | 'TIMEOUT' | 'UNSUPPORTED' | 'INSECURE_CONTEXT';

function mapError(error: GeolocationPositionError): DeviceLocationError {
  if (error.code === error.PERMISSION_DENIED) return 'PERMISSION_DENIED';
  if (error.code === error.POSITION_UNAVAILABLE) return 'POSITION_UNAVAILABLE';
  return 'TIMEOUT';
}

function toPoint(latitude: number, longitude: number, accuracy: number | null | undefined, timestamp: number): TrackingPoint | null {
  if (!isValidCoordinate(latitude, longitude)) return null;
  return {
    latitude,
    longitude,
    accuracyMeters: Number.isFinite(accuracy) ? Number(accuracy) : null,
    capturedAt: new Date(timestamp || Date.now()).toISOString(),
  };
}

export function useDeviceLocation(enabled: boolean) {
  const [point, setPoint] = useState<TrackingPoint | null>(null);
  const [error, setError] = useState<DeviceLocationError | null>(null);
  const [loading, setLoading] = useState(false);
  const [watching, setWatching] = useState(false);
  const [backgroundPaused, setBackgroundPaused] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const watchId = useRef<number | null>(null);
  const hasFix = useRef(false);

  const stop = useCallback(() => {
    if (watchId.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchId.current);
    }
    watchId.current = null;
    setWatching(false);
  }, []);

  const retry = useCallback(() => {
    stop();
    setError(null);
    setLoading(true);
    beginBrowserPositionFromUserGesture();
    setRetryNonce((value) => value + 1);
  }, [stop]);

  useEffect(() => {
    if (!enabled) {
      stop();
      setLoading(false);
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('UNSUPPORTED');
      setLoading(false);
      return;
    }

    const geo = navigator.geolocation;
    let cancelled = false;
    let currentWatch: number | null = null;

    const applyPosition = (position: GeolocationPosition) => {
      const next = toPoint(
        position.coords.latitude,
        position.coords.longitude,
        position.coords.accuracy,
        position.timestamp,
      );
      if (!next) {
        if (!cancelled && !hasFix.current) setError('POSITION_UNAVAILABLE');
        return;
      }
      if (cancelled) return;
      hasFix.current = true;
      setError(null);
      setLoading(false);
      setPoint(next);
    };

    const startWatch = (highAccuracy: boolean) => {
      if (cancelled) return;
      currentWatch = geo.watchPosition(
        applyPosition,
        (positionError) => {
          const mapped = mapError(positionError);
          if (highAccuracy && mapped !== 'PERMISSION_DENIED') {
            if (currentWatch !== null) geo.clearWatch(currentWatch);
            startWatch(false);
            return;
          }
          if (mapped === 'PERMISSION_DENIED') {
            if (currentWatch !== null) geo.clearWatch(currentWatch);
            currentWatch = null;
            watchId.current = null;
            if (!cancelled) {
              setWatching(false);
              setError(mapped);
              setLoading(false);
            }
            return;
          }
          // Timeout / unavailable on watch must not wipe a real first fix.
          if (!cancelled && !hasFix.current) {
            setError(mapped);
            setLoading(false);
          }
        },
        highAccuracy
          ? { enableHighAccuracy: true, maximumAge: 15_000, timeout: 20_000 }
          : { enableHighAccuracy: false, maximumAge: 15_000, timeout: 20_000 },
      );
      watchId.current = currentWatch;
      if (!cancelled) setWatching(true);
    };

    setLoading(true);
    setError(null);
    void (takePendingBrowserPosition() ?? readBrowserPosition(geo))
      .then((coords) => {
        if (cancelled) return;
        const next = toPoint(coords.latitude, coords.longitude, coords.accuracy, coords.timestamp);
        if (!next) {
          setError('POSITION_UNAVAILABLE');
          setLoading(false);
          return;
        }
        hasFix.current = true;
        setError(null);
        setPoint(next);
        setLoading(false);
        startWatch(true);
      })
      .catch((caught) => {
        if (cancelled) return;
        if (caught instanceof BrowserGeolocationError) {
          setError(caught.code === 'INVALID_COORDINATES' ? 'POSITION_UNAVAILABLE' : caught.code);
        } else {
          setError('POSITION_UNAVAILABLE');
        }
        setLoading(false);
      });

    return () => {
      cancelled = true;
      if (currentWatch !== null) geo.clearWatch(currentWatch);
      watchId.current = null;
      setWatching(false);
    };
  }, [enabled, retryNonce, stop]);

  // Browsers throttle or suspend geolocation when the tab/app is backgrounded.
  // Surface that honestly instead of presenting a frozen point as live.
  useEffect(() => {
    const onVisibility = () => {
      const hidden = document.visibilityState === 'hidden';
      setBackgroundPaused(hidden);
      if (hidden) setWatching(false);
      else if (enabled && watchId.current !== null) setWatching(true);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [enabled]);

  return { point, error, loading, watching, backgroundPaused, stop, retry };
}
