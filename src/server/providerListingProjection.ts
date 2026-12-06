export function publicProviderListingView<T extends object>(listing: T): Omit<T, 'providerPhone' | 'providerEmail' | 'ownerUserId' | 'providerId'> {
  const source = listing as T & Record<string, unknown>;
  const {
    providerPhone: _providerPhone,
    providerEmail: _providerEmail,
    ownerUserId: _ownerUserId,
    providerId: _providerId,
    ...publicListing
  } = source;
  return publicListing as Omit<T, 'providerPhone' | 'providerEmail' | 'ownerUserId' | 'providerId'>;
}
