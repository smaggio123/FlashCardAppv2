import type { Metadata } from "next";
import { Suspense } from "react";
import { SetList, SetListSkeleton } from "@/components/library/set-list";
import { RefreshAfterOpening } from "@/components/sets/mark-opened";
import { requireUser } from "@/lib/auth/session";
import { listFolders } from "@/lib/db/folders";
import { listSets } from "@/lib/db/sets";

export const metadata: Metadata = { title: "Library · Flashcards" };

export default function LibraryPage() {
  return (
    <>
      <RefreshAfterOpening />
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
  const [sets, folders] = await Promise.all([
    listSets(user.id),
    listFolders(user.id),
  ]);

  return (
    <SetList
      sets={sets.map((set) => ({
        id: set.id,
        title: set.title,
        pairCount: set._count.pairs,
        folderId: set.folder.id,
        folderName: set.folder.name,
        isPublic: set.isPublic,
        shareToken: set.shareToken,
        openedAt: set.lastOpenedAt.toISOString(),
        editedAt: set.updatedAt.toISOString(),
      }))}
      folders={folders.map(({ id, name }) => ({ id, name }))}
      emptyMessage="No sets yet."
      emptyHint="A set is a list of terms and their definitions. Make one, then study it in six ways."
    />
  );
}
