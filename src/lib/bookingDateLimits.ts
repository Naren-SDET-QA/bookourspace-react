/**
 * Customer and host booking calendars use the viewer's local calendar day.
 * UTC `toISOString().slice(0, 10)` can be yesterday in India after dusk.
 */

export function localIsoDate(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function addLocalIsoDays(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(year || 1970, (month || 1) - 1, day || 1);
  date.setDate(date.getDate() + days);
  return localIsoDate(date);
}

export function clampDateToMin(value: string, minIso: string): string {
  if (!value) return value;
  return value < minIso ? minIso : value;
}

export function isPastLocalDate(iso: string, now = new Date()): boolean {
  return Boolean(iso) && iso < localIsoDate(now);
}

export function localDateTimeMin(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${localIsoDate(now)}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function clampDateTimeToMin(value: string, min: string): string {
  if (!value) return value;
  return value < min ? min : value;
}

/** Calendar nights between two YYYY-MM-DD values, ignoring timezone offsets. */
export function nightsBetweenLocalIso(checkIn: string, checkOut: string): number {
  if (!checkIn || !checkOut) return 0;
  const [inYear, inMonth, inDay] = checkIn.split('-').map(Number);
  const [outYear, outMonth, outDay] = checkOut.split('-').map(Number);
  if (![inYear, inMonth, inDay, outYear, outMonth, outDay].every((part) => Number.isFinite(part))) return 0;
  const start = Date.UTC(inYear, (inMonth || 1) - 1, inDay || 1);
  const end = Date.UTC(outYear, (outMonth || 1) - 1, outDay || 1);
  if (end <= start) return 0;
  return Math.round((end - start) / 86_400_000);
}

export function stayDateRangeMessage(checkIn: string, checkOut: string, today = localIsoDate()): string {
  if (!checkIn && !checkOut) return 'Choose check-in and check-out dates.';
  if (!checkIn || !checkOut) return 'Choose both a check-in and a check-out date.';
  if (checkIn < today) return 'Check-in cannot be before today.';
  if (checkOut <= checkIn) return 'Check-out must be after check-in.';
  if (nightsBetweenLocalIso(checkIn, checkOut) > 365) return 'Stays can be booked for up to 365 nights.';
  return '';
}

export function coerceStayCheckIn(value: string, today = localIsoDate()): string {
  if (!value) return '';
  return value < today ? today : value;
}

export function coerceStayCheckOut(checkIn: string, checkOut: string, today = localIsoDate()): string {
  const minOut = checkIn ? addLocalIsoDays(checkIn, 1) : addLocalIsoDays(today, 1);
  if (!checkOut || checkOut < minOut) return minOut;
  return checkOut;
}

export function applyStayCheckIn(nextCheckIn: string, currentCheckOut: string, today = localIsoDate()): { checkIn: string; checkOut: string } {
  const checkIn = coerceStayCheckIn(nextCheckIn, today);
  if (!checkIn) return { checkIn: '', checkOut: currentCheckOut };
  return { checkIn, checkOut: coerceStayCheckOut(checkIn, currentCheckOut, today) };
}

export function applyStayCheckOut(checkIn: string, nextCheckOut: string, today = localIsoDate()): { checkIn: string; checkOut: string } {
  const inDate = coerceStayCheckIn(checkIn, today);
  return { checkIn: inDate, checkOut: coerceStayCheckOut(inDate, nextCheckOut, today) };
}
