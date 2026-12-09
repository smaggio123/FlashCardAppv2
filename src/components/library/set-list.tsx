import { type FolderOption, SetActions } from "./set-actions";

export type SetListItem = {
  id: string;
  title: string;
  pairCount: number;
  folderId: string;
  /** Shown in the "All" view, where sets from every folder are mixed. */
  folderName?: string;
};

export function SetList({
  sets,
  folders,
  emptyMessage,
}: {
  sets: SetListItem[];
  /** The user's folders, for "Move to folder". */
  folders: FolderOption[];
  emptyMessage: string;
}) {
  if (sets.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
        {emptyMessage}
      </p>
    );
  }

  return (
    <ul aria-label="Sets" className="grid gap-2">
      {sets.map((set) => (
        <li
          key={set.id}
          className="flex items-center gap-3 rounded-lg border bg-card px-4 py-3"
        >
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{set.title}</p>
            <p className="text-sm text-muted-foreground">
              {set.pairCount} {set.pairCount === 1 ? "term" : "terms"}
              {set.folderName ? ` · ${set.folderName}` : null}
            </p>
          </div>
          <SetActions set={set} folders={folders} />
        </li>
      ))}
    </ul>
  );
}

/** Placeholder rows while the sets stream in. */
export function SetListSkeleton() {
  return (
    <div className="grid gap-2" aria-hidden>
      {[0, 1, 2].map((row) => (
        <div key={row} className="h-[66px] animate-pulse rounded-lg bg-muted" />
      ))}
    </div>
  );
}
