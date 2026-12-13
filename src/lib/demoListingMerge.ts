/**
 * Merge the local demo fixture catalog with live public listings.
 *
 * Demo mode is only enabled in local development/preview. The previous code
 * skipped the seed entirely when the live feed had more than 20 rows, which
 * left whole modules (PGs, classes, services, venues) empty whenever the local
 * database contained stays only. Live rows win on id conflicts; seed rows fill
 * every module that the live feed does not provide.
 */
export function mergeDemoListings<T extends { id: string }>(seeded: readonly T[], live: readonly T[]): T[] {
  const merged = new Map<string, T>();
  for (const item of seeded) merged.set(item.id, item);
  for (const item of live) merged.set(item.id, item);
  return [...merged.values()];
}
