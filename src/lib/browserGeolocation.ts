import { isValidCoordinate } from './deliveryTracking';

export type BrowserGeolocationErrorCode =
  | 'PERMISSION_DENIED'
  | 'POSITION_UNAVAILABLE'
  | 'TIMEOUT'
  | 'UNSUPPORTED'
  | 'INSECURE_CONTEXT'
  | 'INVALID_COORDINATES';

export class BrowserGeolocationError extends Error {
  readonly code: BrowserGeolocationErrorCode;

  constructor(code: BrowserGeolocationErrorCode) {
    super(code);
    this.name = 'BrowserGeolocationError';
    this.code = code;
  }
}

export interface BrowserCoordinates {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  timestamp: number;
}

export interface BrowserGeolocationLike {
  getCurrentPosition(
    successCallback: PositionCallback,
    errorCallback?: PositionErrorCallback,
    options?: PositionOptions,
  ): void;
}

/** Chrome desktop often fails a high-accuracy first request. Try cache, then network, then GPS. */
export const BROWSER_POSITION_ATTEMPTS: readonly PositionOptions[] = [
  { enableHighAccuracy: false, timeout: 8_000, maximumAge: 120_000 },
  { enableHighAccuracy: false, timeout: 15_000, maximumAge: 0 },
  { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
];

export function browserGeolocationSupported(
  geo: BrowserGeolocationLike | undefined | null = typeof navigator !== 'undefined' ? navigator.geolocation : undefined,
): boolean {
  return Boolean(geo && typeof geo.getCurrentPosition === 'function');
}

export function mapGeolocationPositionError(error: { code?: number } | null | undefined): Exclude<
  BrowserGeolocationErrorCode,
  'UNSUPPORTED' | 'INSECURE_CONTEXT' | 'INVALID_COORDINATES'
> {
  if (error?.code === 1) return 'PERMISSION_DENIED';
  if (error?.code === 2) return 'POSITION_UNAVAILABLE';
  return 'TIMEOUT';
}

function isNativeAppShell(): boolean {
  try {
    return typeof window !== 'undefined' && Boolean((window as any).Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
}

export function gpsUserMessage(code: string | null | undefined, options: { native?: boolean } = {}): string {
  const native = options.native ?? isNativeAppShell();
  if (code === 'PERMISSION_DENIED') {
    return native
      ? 'Location permission denied. Allow location for BookOurSpace in device settings, then tap Retry GPS.'
      : 'Location permission denied. Allow location for this site in Chrome, then tap Retry GPS.';
  }
  if (code === 'INSECURE_CONTEXT') {
    return native
      ? 'Location needs a secure connection. Reopen BookOurSpace on a secure network, then tap Retry GPS.'
      : 'Chrome only shares GPS on HTTPS or localhost. Open http://127.0.0.1:3000, then tap Retry GPS.';
  }
  if (code === 'UNSUPPORTED') {
    return native
      ? 'This device has no GPS API. Type the address or pick a city.'
      : 'This browser has no GPS API. Type the address or pick a city.';
  }
  if (code === 'POSITION_UNAVAILABLE' || code === 'TIMEOUT') {
    return native
      ? 'Could not read GPS yet. Allow location for BookOurSpace in device settings, keep this screen open, then tap Retry GPS.'
      : 'Could not read GPS yet. Allow location in Chrome, keep this screen open, then tap Retry GPS.';
  }
  return '';
}

function resolveSecureContext(explicit?: boolean): boolean {
  if (typeof explicit === 'boolean') return explicit;
  return typeof window === 'undefined' ? true : window.isSecureContext !== false;
}

function readOnce(geo: BrowserGeolocationLike, options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    geo.getCurrentPosition(resolve, reject, options);
  });
}

/**
 * Chrome only shows the location prompt during a user tap. Starting
 * `getCurrentPosition` in a later React effect is ignored. Call this from the
 * click that opens GPS, then `takePendingBrowserPosition` from the overlay.
 */
let pendingBrowserPosition: Promise<BrowserCoordinates> | null = null;

export function beginBrowserPositionFromUserGesture(
  geo: BrowserGeolocationLike | undefined | null = typeof navigator !== 'undefined' ? navigator.geolocation : undefined,
  env: { isSecureContext?: boolean } = {},
): Promise<BrowserCoordinates> {
  const request = readBrowserPosition(geo, env);
  pendingBrowserPosition = request;
  return request;
}

export function takePendingBrowserPosition(): Promise<BrowserCoordinates> | null {
  const pending = pendingBrowserPosition;
  pendingBrowserPosition = null;
  return pending;
}

export function hasPendingBrowserPosition(): boolean {
  return pendingBrowserPosition != null;
}

/**
 * Read a browser GPS fix. Tries even when `isSecureContext` is false if the
 * Geolocation API exists — Chrome on HTTP LAN IPs still exposes the API and
 * returns a real error we can map, instead of a false "GPS not available".
 */
export async function readBrowserPosition(
  geo: BrowserGeolocationLike | undefined | null = typeof navigator !== 'undefined' ? navigator.geolocation : undefined,
  env: { isSecureContext?: boolean } = {},
): Promise<BrowserCoordinates> {
  const secure = resolveSecureContext(env.isSecureContext);
  if (!browserGeolocationSupported(geo)) {
    throw new BrowserGeolocationError(secure ? 'UNSUPPORTED' : 'INSECURE_CONTEXT');
  }

  let lastCode: BrowserGeolocationErrorCode = 'POSITION_UNAVAILABLE';
  for (const attempt of BROWSER_POSITION_ATTEMPTS) {
    try {
      const position = await readOnce(geo as BrowserGeolocationLike, attempt);
      const { latitude, longitude, accuracy } = position.coords;
      if (!isValidCoordinate(latitude, longitude)) {
        lastCode = 'POSITION_UNAVAILABLE';
        continue;
      }
      return {
        latitude,
        longitude,
        accuracy: Number.isFinite(accuracy) ? accuracy : null,
        timestamp: position.timestamp || Date.now(),
      };
    } catch (error) {
      lastCode = mapGeolocationPositionError(error as { code?: number });
      if (lastCode === 'PERMISSION_DENIED') break;
    }
  }

  if (lastCode !== 'PERMISSION_DENIED' && !secure) {
    throw new BrowserGeolocationError('INSECURE_CONTEXT');
  }
  throw new BrowserGeolocationError(lastCode);
}
