/** Unset / All Cities / All Locations — listings stay available in every module. */
export function isOpenLocationFilter(value: string | null | undefined): boolean {
  const selected = value?.trim().toLowerCase();
  return !selected || selected === 'all' || selected === 'all cities' || selected === 'all locations' || selected === 'all india';
}

/** Match a selected city without treating an unset/All Cities choice as a filter. */
export function matchesSelectedCity(listingCity: string | null | undefined, selectedCity: string | null | undefined): boolean {
  if (isOpenLocationFilter(selectedCity)) return true;
  return Boolean(listingCity?.toLowerCase().includes(selectedCity!.trim().toLowerCase()));
}

export function filterListingsByCity<T extends { location?: { city?: string | null } }>(items: readonly T[], selectedCity: string | null | undefined): T[] {
  if (isOpenLocationFilter(selectedCity)) return [...items];
  return items.filter((item) => matchesSelectedCity(item.location?.city, selectedCity));
}

export interface SelectedLocationFilter {
  city?: string | null;
  area?: string | null;
  pincode?: string | null;
}

function locationHaystack(location: { city?: string | null; area?: string | null; pincode?: string | null } | undefined): string {
  return `${location?.city ?? ''} ${location?.area ?? ''} ${location?.pincode ?? ''}`.toLowerCase();
}

function haystackHas(haystack: string, value: string): boolean {
  const tokens = value
    .toLowerCase()
    .split(/[/,&]| and /)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2);
  if (tokens.length === 0) return haystack.includes(value.toLowerCase());
  return tokens.some((token) => haystack.includes(token));
}

/** Match real listing city, area and PIN. City, area and PIN each constrain the list. */
export function matchesSelectedLocation(
  location: { city?: string | null; area?: string | null; pincode?: string | null } | undefined,
  selected: SelectedLocationFilter | string | null | undefined,
): boolean {
  const filter: SelectedLocationFilter = typeof selected === 'string' ? { city: selected } : selected || {};
  const haystack = locationHaystack(location);
  const city = filter.city?.trim() || '';
  const area = filter.area?.trim() || '';
  const pin = filter.pincode?.trim() || '';
  if (city && !isOpenLocationFilter(city) && !haystackHas(haystack, city)) return false;
  if (area && !isOpenLocationFilter(area) && area.toLowerCase() !== city.toLowerCase() && !haystackHas(haystack, area)) return false;
  if (pin && !isOpenLocationFilter(pin) && !haystackHas(haystack, pin)) return false;
  return true;
}

export function filterListingsByLocation<T extends { location?: { city?: string | null; area?: string | null; pincode?: string | null } }>(
  items: readonly T[],
  selected: SelectedLocationFilter | string | null | undefined,
): T[] {
  return items.filter((item) => matchesSelectedLocation(item.location, selected));
}
