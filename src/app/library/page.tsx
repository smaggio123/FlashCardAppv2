import type { Metadata } from "next";
import { Suspense } from "react";
import { SetList, SetListSkeleton } from "@/components/library/set-list";
import { requireUser } from "@/lib/auth/session";
import { listSets } from "@/lib/db/sets";

export const metadata: Metadata = { title: "Library · Flashcards" };

export default function LibraryPage() {
  return (
    <>
      <h1 className="mb-4 text-2xl font-semibold">All sets</h1>
      <Suspense fallback={<SetListSkeleton />}>
        <AllSets />
      </Suspense>
    </>
  );
}

async function AllSets() {
  // src/proxy.ts already redirects visitors with no session cookie. This
  // catches the rest: cookies for expired, signed-out or made-up sessions.
  const user = await requireUser("/library");
  const sets = await listSets(user.id);

  return (
    <SetList
      sets={sets.map((set) => ({
        id: set.id,
        title: set.title,
        pairCount: set._count.pairs,
        folderName: set.folder.name,
      }))}
      emptyMessage="No sets yet."
    />
  );
}
