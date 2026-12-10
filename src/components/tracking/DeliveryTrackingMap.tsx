import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { TrackingPoint } from '../../lib/deliveryTrackingClient';

export function DeliveryTrackingMap({
  point,
  stale = false,
  label = 'Live location',
  emptyLabel = "Waiting for the assigned helper's real device GPS…",
}: {
  point: TrackingPoint | null;
  stale?: boolean;
  label?: string;
  emptyLabel?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const accuracyRef = useRef<L.Circle | null>(null);

  useEffect(() => {
    if (!point || !containerRef.current) return;

    const latlng: L.LatLngExpression = [point.latitude, point.longitude];
    let map = mapRef.current;
    if (!map) {
      map = L.map(containerRef.current, {
        zoomControl: true,
        attributionControl: true,
        scrollWheelZoom: false,
      }).setView(latlng, 16);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
      mapRef.current = map;
      const invalidate = () => map?.invalidateSize();
      requestAnimationFrame(invalidate);
      window.setTimeout(invalidate, 180);
    }

    if (!markerRef.current) {
      markerRef.current = L.marker(latlng, {
        icon: L.divIcon({
          className: '',
          html: `<span style="display:flex;width:28px;height:28px;align-items:center;justify-content:center;border-radius:9999px;background:${stale ? '#64748b' : '#7c3aed'};border:3px solid white;box-shadow:0 4px 14px rgba(15,23,42,.35);color:white;font-size:14px">●</span>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        }),
      }).addTo(map);
    } else {
      markerRef.current.setLatLng(latlng);
      markerRef.current.setIcon(L.divIcon({
        className: '',
        html: `<span style="display:flex;width:28px;height:28px;align-items:center;justify-content:center;border-radius:9999px;background:${stale ? '#64748b' : '#7c3aed'};border:3px solid white;box-shadow:0 4px 14px rgba(15,23,42,.35);color:white;font-size:14px">●</span>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      }));
    }
    if (point.accuracyMeters && point.accuracyMeters > 0) {
      if (!accuracyRef.current) {
        accuracyRef.current = L.circle(latlng, { radius: point.accuracyMeters, color: '#7c3aed', fillColor: '#c4b5fd', fillOpacity: 0.2, weight: 1 }).addTo(map);
      } else {
        accuracyRef.current.setLatLng(latlng).setRadius(point.accuracyMeters);
      }
    } else if (accuracyRef.current) {
      accuracyRef.current.remove();
      accuracyRef.current = null;
    }
    map.invalidateSize();
    map.setView(latlng, Math.max(map.getZoom(), 15), { animate: true });
  }, [point, stale]);

  useEffect(() => () => {
    markerRef.current?.remove();
    accuracyRef.current?.remove();
    mapRef.current?.remove();
    markerRef.current = null;
    accuracyRef.current = null;
    mapRef.current = null;
  }, []);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900">
      <div
        ref={containerRef}
        className="h-[min(52vh,420px)] min-h-[220px] w-full sm:h-[340px] md:h-[380px]"
        aria-label={label}
      />
      {!point && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-100/95 px-6 text-center text-[12px] font-semibold text-slate-600 dark:bg-slate-900/95 dark:text-slate-300">
          {emptyLabel}
        </div>
      )}
      {point && stale && (
        <span className="absolute left-2 top-2 rounded-full bg-slate-900/85 px-2 py-1 text-[9px] font-black uppercase tracking-wide text-white">
          Location stale
        </span>
      )}
    </div>
  );
}

export default DeliveryTrackingMap;
