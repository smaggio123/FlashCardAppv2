import { MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";

export type SetListItem = {
  id: string;
  title: string;
  pairCount: number;
  /** Shown in the "All" view, where sets from every folder are mixed. */
  folderName?: string;
};

export function SetList({
  sets,
  emptyMessage,
}: {
  sets: SetListItem[];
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
          {/* Move, rename and delete arrive with the set menu in step 3.3. */}
          <Button
            variant="ghost"
            size="icon"
            disabled
            aria-label={`Actions for ${set.title}`}
          >
            <MoreHorizontal aria-hidden />
          </Button>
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
