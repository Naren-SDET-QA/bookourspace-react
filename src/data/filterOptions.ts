// Compact controls used by the customer search shell. Keep these separate
// from comprehensiveListings.ts, which contains optional preview inventory.
export const popularAreasList = [
  'All Areas in City',
  'Madhapur / Hitech City',
  'Gachibowli Financial District',
  'Kukatpally / KPHB',
  'Banjara Hills, Road 12',
  'Jubilee Hills',
  'Kondapur / Miyapur',
  'Begumpet / Ameerpet',
  'Secunderabad',
];

/** City → neighbourhoods for the location picker (Hyderabad first, then other metros). */
export const cityAreaCatalog: Record<string, string[]> = {
  Hyderabad: popularAreasList.filter((area) => area !== 'All Areas in City'),
  Secunderabad: ['Secunderabad', 'Begumpet / Ameerpet', 'Trimulgherry', 'Alwal'],
  Bengaluru: ['Koramangala', 'Indiranagar', 'Whitefield', 'HSR Layout', 'Jayanagar', 'Electronic City'],
  Chennai: ['T Nagar', 'Anna Nagar', 'Adyar', 'Velachery', 'OMR'],
  Mumbai: ['Andheri', 'Bandra', 'Powai', 'Thane', 'Navi Mumbai'],
  Pune: ['Hinjewadi', 'Kothrud', 'Viman Nagar', 'Hadapsar', 'Baner'],
  Delhi: ['Connaught Place', 'Dwarka', 'Rohini', 'Saket', 'Karol Bagh'],
};

export function areasForCity(city: string | null | undefined): string[] {
  const needle = city?.trim().toLowerCase() || '';
  if (!needle) return [];
  const key = Object.keys(cityAreaCatalog).find((name) => name.toLowerCase() === needle);
  return key ? cityAreaCatalog[key] : [];
}

export const distanceRadiuses = [
  { id: 'all', label: 'All Distances', maxKm: 999 },
  { id: '5', label: 'Within 5 km', maxKm: 5 },
  { id: '10', label: 'Within 10 km', maxKm: 10 },
  { id: '15', label: 'Within 15 km', maxKm: 15 },
];
