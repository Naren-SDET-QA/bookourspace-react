import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clock3,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Share2,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { BOS_CALL_HREF, whatsappHref } from '../lib/contactNumbers';
import { useDeviceLocation } from '../hooks/useDeviceLocation';
import { useDeliveryTracking } from '../hooks/useDeliveryTracking';
import { gpsUserMessage } from '../lib/browserGeolocation';
import {
  deriveJourneyMetrics,
  isLiveDeliveryStatus,
  isLocationStale,
  isTerminalDeliveryStatus,
  isValidCoordinate,
  trackingStatusLabel,
} from '../lib/deliveryTracking';
import { formatJourneyDistance, formatJourneyEta } from '../lib/humanHelpBookings';
import { DeliveryTrackingMap } from './tracking/DeliveryTrackingMap';
import type { TrackingPoint } from '../lib/deliveryTrackingClient';

interface HelperLiveTrackingProps {
  bookingId: string;
  taskLabel: string;
  address: string;
  initialLat?: number | null;
  initialLng?: number | null;
  onBack: () => void;
}

const BOOKING_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function ageLabel(capturedAt: string | undefined, now: number): string {
  if (!capturedAt) return 'waiting';
  const seconds = Math.max(0, Math.floor((now - new Date(capturedAt).getTime()) / 1000));
  if (seconds <= 1) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;
  return `${Math.floor(seconds / 60)}m ago`;
}

function helperPointFromSnapshot(location: TrackingPoint | null | undefined): TrackingPoint | null {
  if (!location) return null;
  if (!isValidCoordinate(location.latitude, location.longitude)) return null;
  return location;
}

export function HelperLiveTracking({ bookingId, taskLabel, address, onBack }: HelperLiveTrackingProps) {
  const deliveryBookingId = BOOKING_UUID.test(bookingId) ? bookingId : null;
  const {
    point: gpsPoint,
    error: gpsError,
    loading: gpsLoading,
    watching: gpsWatching,
    backgroundPaused,
    retry: retryGps,
  } = useDeviceLocation(true);
  const {
    snapshot,
    stale: helperStale,
    live: deliveryLive,
    lastRefresh,
  } = useDeliveryTracking(deliveryBookingId);
  const [clock, setClock] = useState(Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const helperPoint = helperPointFromSnapshot(snapshot?.latestLocation);
  const helperGpsFresh = Boolean(helperPoint && !isLocationStale(helperPoint.capturedAt, clock) && !helperStale);
  const helperOnTheWay = Boolean(
    snapshot
      && snapshot.status === 'in_progress'
      && snapshot.trackingEnabled
      && helperGpsFresh,
  );
  const helperAssigned = Boolean(
    snapshot
      && (snapshot.helperAssignedAt || snapshot.status === 'accepted' || snapshot.status === 'in_progress' || snapshot.status === 'completed'),
  );
  const completed = snapshot?.status === 'completed';
  const customerLive = Boolean(gpsWatching && gpsPoint && !gpsError && !backgroundPaused);
  const helperLive = Boolean(deliveryLive && helperGpsFresh && snapshot && isLiveDeliveryStatus(snapshot.status) && !isTerminalDeliveryStatus(snapshot.status));
  const showLive = customerLive || helperLive;
  const mapPoint = helperPoint || gpsPoint;
  const mapStale = helperPoint ? helperStale : Boolean(gpsPoint && !customerLive);
  const metrics = deriveJourneyMetrics(helperPoint, gpsPoint);
  const explainedGps = gpsUserMessage(gpsError);
  const lastFixAt = helperPoint?.capturedAt || gpsPoint?.capturedAt || (lastRefresh ? new Date(lastRefresh).toISOString() : undefined);

  let gpsStatus = 'Requesting your GPS…';
  if (explainedGps) gpsStatus = explainedGps;
  else if (gpsLoading && !gpsPoint) gpsStatus = 'Requesting your GPS… Allow location if Chrome asks.';
  else if (customerLive) gpsStatus = 'Your GPS is live on the map. Distance and time appear when the assigned helper shares GPS.';
  else if (gpsPoint && backgroundPaused) gpsStatus = 'GPS paused while this tab is in the background.';
  else if (gpsPoint) gpsStatus = 'Last GPS fix is on the map. Tap Retry GPS for a fresh reading.';
  else if (!gpsLoading) gpsStatus = 'Waiting for a GPS fix. Tap Retry GPS, then allow location.';

  const statusLine = completed
    ? 'Completed'
    : helperOnTheWay
      ? trackingStatusLabel('in_progress')
      : helperAssigned
        ? trackingStatusLabel('accepted')
        : 'Waiting for assignment';

  const timeline = useMemo(() => {
    const rows = [
      {
        id: 'searching',
        label: 'Finding a helper',
        detail: 'Matching you with a verified helper nearby.',
        done: helperAssigned || helperOnTheWay || completed,
        current: !helperAssigned && !completed,
      },
      {
        id: 'accepted',
        label: 'Helper assigned',
        detail: helperAssigned ? 'A helper is assigned to this booking.' : 'Waiting for a helper to accept this booking.',
        done: helperOnTheWay || completed,
        current: helperAssigned && !helperOnTheWay && !completed,
      },
      {
        id: 'enroute',
        label: 'On the way',
        detail: helperOnTheWay
          ? 'Assigned helper GPS is live.'
          : 'Shown when the assigned helper is in progress and sharing GPS.',
        done: completed,
        current: helperOnTheWay && !completed,
      },
      {
        id: 'completed',
        label: 'Completed',
        detail: completed ? 'Task completed.' : 'Shown when this booking is completed.',
        done: false,
        current: completed,
      },
    ];
    return rows;
  }, [completed, helperAssigned, helperOnTheWay]);

  const share = async () => {
    const url = `${window.location.origin}${window.location.pathname}#human-help-tracking-${bookingId}`;
    try {
      if (navigator.share) await navigator.share({ title: `Track ${bookingId}`, text: `${taskLabel} · ${address}`, url });
      else await navigator.clipboard.writeText(url);
    } catch {
      /* user cancelled */
    }
  };

  return (
    <div className="fixed inset-0 z-[140] overflow-y-auto bg-[#f7f7fb] text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-3xl items-center gap-3 px-4">
          <button type="button" onClick={onBack} aria-label="Back" className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-700">
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-black text-[#1f1650]">Live tracking</p>
            <p className="truncate text-[10px] font-semibold text-slate-500">{bookingId} · {taskLabel}</p>
          </div>
          <span
            data-testid="human-help-live-badge"
            className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[9px] font-black uppercase tracking-wide ${
              showLive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {showLive ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /> : null}
            {showLive ? 'Live' : 'Waiting'}
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-4 pb-8 pt-4">
        <section aria-live="polite" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wide text-[#7c3aed]">{completed ? 'Completed' : 'Live GPS'}</p>
              <p className="mt-0.5 text-2xl font-black text-[#1f1650]">
                {completed ? 'Thank you' : customerLive ? 'Your GPS is live' : gpsLoading ? 'Requesting GPS' : gpsPoint ? 'Last GPS fix' : 'Waiting for GPS'}
              </p>
              <p className="mt-1 text-[12px] font-semibold text-slate-500">{statusLine}</p>
            </div>
            <div className="text-right">
              <p className="text-[9px] font-bold uppercase tracking-wide text-slate-400">Updated</p>
              <p className="text-[11px] font-black text-slate-600">{ageLabel(lastFixAt, clock)}</p>
            </div>
          </div>

          <div className="mt-4" data-testid="human-help-live-gps">
            <DeliveryTrackingMap
              point={mapPoint}
              stale={Boolean(mapPoint && mapStale)}
              label={`Live GPS for ${bookingId}`}
              emptyLabel="Waiting for your GPS…"
            />
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-bold text-slate-600">
                <Navigation className="h-3.5 w-3.5 shrink-0 text-[#7c3aed]" />
                <span data-testid="human-help-live-coords" className="min-w-0 truncate">
                  {gpsPoint ? `${gpsPoint.latitude.toFixed(5)}, ${gpsPoint.longitude.toFixed(5)}` : gpsLoading ? 'Requesting GPS…' : 'Waiting for GPS'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-bold text-slate-600">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#7c3aed]" />
                <span className="min-w-0 truncate">
                  {helperPoint
                    ? `${helperPoint.latitude.toFixed(5)}, ${helperPoint.longitude.toFixed(5)}`
                    : 'Waiting for assigned helper GPS'}
                </span>
              </div>
            </div>
            {metrics ? (
              <p className="mt-2 text-[11px] font-semibold text-slate-500">
                {formatJourneyDistance(metrics.distanceMeters)} · {formatJourneyEta(metrics.etaSeconds)}
              </p>
            ) : null}
            <p role="status" className="mt-2 text-[11px] font-semibold leading-4 text-slate-500">{gpsStatus}</p>
            <button
              type="button"
              onClick={retryGps}
              data-testid="human-help-live-retry-gps"
              className="mt-2 rounded-lg bg-[#f5f3ff] px-2 py-1 text-[11px] font-bold text-[#5b21b6]"
            >
              Retry GPS
            </button>
            <p className="mt-1 truncate text-[10px] font-semibold text-slate-400">{address}</p>
          </div>

          <div className="mt-3 flex items-start gap-3 rounded-xl border border-slate-200 p-2.5">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#ede9fe] text-[#5b21b6]">
              <UserCheck className="h-6 w-6" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1 text-[12px] font-black text-[#1f1650]">
                {helperAssigned ? 'Assigned helper' : 'Waiting for assigned helper'}
                {helperAssigned ? <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> : null}
              </p>
              <p className="text-[10px] font-semibold text-slate-500">
                {helperAssigned ? 'Verified Human Help partner' : 'A helper name appears after someone accepts this booking.'}
              </p>
              <p className="mt-0.5 text-[10px] font-bold text-slate-600">
                {helperOnTheWay ? 'Helper GPS is live' : 'Call or WhatsApp BookOurSpace while you wait'}
              </p>
            </div>
            <div className="flex shrink-0 gap-1.5">
              <a href={BOS_CALL_HREF} aria-label="Call helper" className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-600 text-white"><Phone className="h-3.5 w-3.5" /></a>
              <a href={whatsappHref(`Hi, I am tracking my Human Help booking ${bookingId}.`)} target="_blank" rel="noreferrer" aria-label="WhatsApp helper" className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-700"><MessageCircle className="h-3.5 w-3.5" /></a>
            </div>
          </div>
        </section>

        <section className="mt-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-black text-[#1f1650]">Live updates</h2>
            <button type="button" onClick={() => void share()} className="inline-flex items-center gap-1 text-[10px] font-black text-[#6d28d9]"><Share2 className="h-3.5 w-3.5" /> Share</button>
          </div>
          <ol className="mt-3 space-y-2.5">
            {timeline.map((item) => (
              <li key={item.id} className="flex items-start gap-2.5">
                <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${item.done || item.current ? 'bg-[#7c3aed] text-white' : 'bg-slate-100 text-slate-400'}`}>
                  {item.done ? <Check className="h-3 w-3" /> : item.current ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> : <Clock3 className="h-3 w-3" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={`text-[11px] font-black ${item.current ? 'text-[#5b21b6]' : item.done ? 'text-slate-700' : 'text-slate-400'}`}>{item.label}</p>
                  <p className={`text-[10px] leading-4 ${item.current ? 'text-slate-600' : 'text-slate-400'}`}>{item.detail}</p>
                </div>
                {item.current && <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[8px] font-black text-emerald-700">NOW</span>}
              </li>
            ))}
          </ol>
        </section>

        <div className="mt-3 flex items-start gap-2 rounded-xl border border-violet-100 bg-violet-50/70 p-3 text-[10px] font-semibold leading-4 text-[#5b21b6]">
          <UserCheck className="mt-0.5 h-4 w-4 shrink-0" />
          <p>Keep this screen open for live GPS. Chrome shares location on HTTPS or localhost. If permission was denied, allow location for the site/app in your browser or device settings, then tap Retry GPS.</p>
        </div>
      </main>
    </div>
  );
}

export default HelperLiveTracking;
