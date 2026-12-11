"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { filterSets } from "@/lib/library/filter-sets";
import { sortSets } from "@/lib/library/sort-sets";
import { useLibrarySearch } from "./library-search";
import { type FolderOption, SetActions } from "./set-actions";
import { SetSortMenu, useSetSort } from "./set-sort";

export type SetListItem = {
  id: string;
  title: string;
  pairCount: number;
  folderId: string;
  isPublic: boolean;
  shareToken: string | null;
  /** Shown in the "All" view, where sets from every folder are mixed. */
  folderName?: string;
  /** ISO timestamps, for sorting. */
  openedAt: string;
  editedAt: string;
};

/**
 * The page's sets in the chosen order, narrowed by whatever is typed in the
 * top-bar search.
 */
export function SetList({
  sets,
  folders,
  emptyMessage,
  emptyHint,
  createHref = "/sets/new",
}: {
  sets: SetListItem[];
  /** The user's folders, for "Move to folder". */
  folders: FolderOption[];
  emptyMessage: string;
  /** A sentence under the message saying what to do about it. */
  emptyHint?: string;
  /** Where "Create your first set" goes. */
  createHref?: string;
}) {
  const query = useLibrarySearch();
  const searching = query.trim() !== "";
  const order = useSetSort();
  const shown = sortSets(filterSets(sets, query), order.sort, order.reversed);

  if (sets.length === 0) {
    return (
      <div className="grid justify-items-center gap-3 rounded-lg border border-dashed p-8 text-center">
        <p className="font-medium">{emptyMessage}</p>
        {emptyHint ? (
          <p className="text-sm text-muted-foreground">{emptyHint}</p>
        ) : null}
        <Link href={createHref} className={buttonVariants()}>
          <Plus aria-hidden /> Create your first set
        </Link>
      </div>
    );
  }

  return (
    <>
      {/* Tells screen-reader users how many sets match as they type. */}
      <p role="status" className="sr-only">
        {searching
          ? `${shown.length} ${shown.length === 1 ? "set matches" : "sets match"}`
          : ""}
      </p>
      {sets.length > 1 ? (
        <div className="mb-2 flex justify-end">
          <SetSortMenu choice={order} />
        </div>
      ) : null}
      {shown.length === 0 ? (
        <EmptyMessage>No sets match “{query.trim()}”.</EmptyMessage>
      ) : (
        <ul aria-label="Sets" className="grid grid-cols-1 gap-2">
          {shown.map((set) => (
            <li
              key={set.id}
              className="relative flex items-center gap-3 rounded-lg border bg-card px-4 py-3 transition-colors focus-within:ring-3 focus-within:ring-ring/50 hover:border-foreground/30 hover:bg-accent/50"
            >
              <div className="min-w-0 flex-1">
                {/* The link's ::after covers the whole row, so the row is
                    clickable; the menu button sits above it. */}
                <Link
                  href={`/sets/${set.id}`}
                  className="block truncate font-medium outline-none after:absolute after:inset-0 after:rounded-lg"
                >
                  {set.title}
                </Link>
                <p className="text-sm text-muted-foreground">
                  {set.pairCount} {set.pairCount === 1 ? "term" : "terms"}
                  {set.folderName ? ` · ${set.folderName}` : null}
                </p>
              </div>
              <div className="relative z-10">
                <SetActions set={set} folders={folders} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function EmptyMessage({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}

/** Placeholder rows while the sets stream in. */
export function SetListSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-2" aria-hidden>
      {[0, 1, 2].map((row) => (
        <div key={row} className="h-[66px] animate-pulse rounded-lg bg-muted" />
      ))}
    </div>
  );
}
