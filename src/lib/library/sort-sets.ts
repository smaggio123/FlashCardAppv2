/** The sort categories, with what each direction is called. */
export const SET_SORTS = [
  {
    value: "opened",
    label: "Last viewed",
    forward: "Newest first",
    backward: "Oldest first",
  },
  {
    value: "edited",
    label: "Last edited",
    forward: "Newest first",
    backward: "Oldest first",
  },
  { value: "name", label: "Name", forward: "A to Z", backward: "Z to A" },
] as const;

export type SetSort = (typeof SET_SORTS)[number]["value"];

export const DEFAULT_SET_SORT: SetSort = "opened";

export function isSetSort(value: unknown): value is SetSort {
  return SET_SORTS.some((sort) => sort.value === value);
}

/** A category, and whether its usual order is turned around. */
export type SortChoice = { sort: SetSort; reversed: boolean };

/** Reads a stored choice such as "name" or "name:reversed". */
export function parseSortChoice(stored: string | null): SortChoice {
  const [sort, direction] = (stored ?? "").split(":");
  return isSetSort(sort)
    ? { sort, reversed: direction === "reversed" }
    : { sort: DEFAULT_SET_SORT, reversed: false };
}

export function formatSortChoice({ sort, reversed }: SortChoice) {
  return reversed ? `${sort}:reversed` : sort;
}

type Sortable = { title: string; openedAt: string; editedAt: string };

// A fixed language, so the server and the browser order names alike.
const byName = new Intl.Collator("en", { sensitivity: "base", numeric: true });

/**
 * A sorted copy of the sets: newest first for the dates (ISO strings, which
 * compare as text), A to Z for names, with "Set 2" before "Set 10". Names
 * settle ties between equal dates. `reversed` turns the whole list around.
 */
export function sortSets<T extends Sortable>(
  sets: readonly T[],
  sort: SetSort,
  reversed = false,
): T[] {
  const date = sort === "opened" ? "openedAt" : "editedAt";
  const sorted = [...sets].sort((a, b) => {
    if (sort !== "name" && a[date] !== b[date]) {
      return a[date] < b[date] ? 1 : -1;
    }
    return byName.compare(a.title, b.title);
  });
  return reversed ? sorted.reverse() : sorted;
}
