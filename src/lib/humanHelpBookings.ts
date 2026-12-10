/** Local Human Help bookings for Services Style 2. Guest-safe; no hosted writes. */

export const HUMAN_HELP_BOOKINGS_KEY = 'bos_human_help_bookings_v1';
export const HUMAN_HELP_BOOKINGS_EVENT = 'bos-human-help-bookings';

export type HumanHelpBookingStatus = 'confirmed' | 'in_progress' | 'completed' | 'cancelled';

export interface HumanHelpBooking {
  id: string;
  bookingRef: string;
  taskType: string;
  taskLabel: string;
  description: string;
  address: string;
  extraAddress: string;
  durationLabel: string;
  hours: number;
  helpers: number;
  amount: number;
  currency: 'INR';
  status: HumanHelpBookingStatus;
  createdAt: string;
  scheduledDate: string;
  timeSlot: string;
  customerLat: number | null;
  customerLng: number | null;
  trackingEnabled: boolean;
}

function canUseStorage(): boolean {
  return typeof localStorage !== 'undefined';
}

export function loadHumanHelpBookings(): HumanHelpBooking[] {
  if (!canUseStorage()) return [];
  try {
    const raw = localStorage.getItem(HUMAN_HELP_BOOKINGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((row): row is HumanHelpBooking => Boolean(row && typeof row === 'object' && typeof (row as HumanHelpBooking).id === 'string'));
  } catch {
    return [];
  }
}

export function saveHumanHelpBooking(booking: HumanHelpBooking): HumanHelpBooking[] {
  const next = [booking, ...loadHumanHelpBookings().filter((row) => row.id !== booking.id)].slice(0, 40);
  if (canUseStorage()) {
    try {
      localStorage.setItem(HUMAN_HELP_BOOKINGS_KEY, JSON.stringify(next));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(HUMAN_HELP_BOOKINGS_EVENT));
      }
    } catch {
      /* quota / privacy */
    }
  }
  return next;
}

export function formatJourneyDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return 'Distance unavailable';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatJourneyEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return 'ETA unavailable';
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}
