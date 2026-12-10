export type TriangleCategoryGroup = { heading: string; items: string[] };
export type TriangleSidebarItem = { id: string; label: string };

/** WhatsApp-style match: case-insensitive substring of the typed query. */
export function serviceTextMatchesQuery(haystack: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return haystack.toLowerCase().includes(q);
}

export function findCategoryForQuery(
  query: string,
  sidebar: TriangleSidebarItem[],
  groups: Record<string, TriangleCategoryGroup[]>,
  aliases: string[] = [],
): string | null {
  const terms = [query, ...aliases].map((term) => term.trim()).filter(Boolean);
  if (terms.length === 0) return null;
  for (const term of terms) {
    const q = term.toLowerCase();
    for (const cat of sidebar) {
      if (serviceTextMatchesQuery(cat.label, q) || serviceTextMatchesQuery(cat.id, q)) return cat.id;
    }
    for (const [id, list] of Object.entries(groups)) {
      for (const group of list) {
        if (serviceTextMatchesQuery(group.heading, q)) return id;
        if (group.items.some((item) => serviceTextMatchesQuery(item, q))) return id;
      }
    }
  }
  return null;
}

export function filterCategoryGroups(
  groups: TriangleCategoryGroup[],
  query: string,
  headingFilter: string,
  aliases: string[] = [],
): TriangleCategoryGroup[] {
  const terms = [query, ...aliases].map((term) => term.trim()).filter(Boolean);
  return groups
    .filter((group) => headingFilter === 'all' || group.heading === headingFilter)
    .map((group) => ({
      ...group,
      items: terms.length === 0
        ? group.items
        : group.items.filter((item) =>
          terms.some((term) => serviceTextMatchesQuery(item, term) || serviceTextMatchesQuery(group.heading, term)),
        ),
    }))
    .filter((group) => group.items.length > 0);
}
