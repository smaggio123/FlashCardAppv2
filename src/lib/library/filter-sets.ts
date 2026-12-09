/** Lowercases and strips accents, so "Écoles" matches "ecoles". */
function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** The words of a search query, normalized. Empty for a blank query. */
export function searchTerms(query: string) {
  return normalize(query).split(/\s+/).filter(Boolean);
}

/**
 * The sets whose title contains every word of the query, in any order,
 * ignoring case and accents. A blank query keeps every set. Order is kept.
 */
export function filterSets<T extends { title: string }>(
  sets: readonly T[],
  query: string,
): T[] {
  const terms = searchTerms(query);
  if (terms.length === 0) return [...sets];
  return sets.filter((set) => {
    const title = normalize(set.title);
    return terms.every((term) => title.includes(term));
  });
}
