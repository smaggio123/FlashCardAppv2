import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FolderActions } from "@/components/library/folder-dialogs";
import { SetList, SetListSkeleton } from "@/components/library/set-list";
import { RefreshAfterOpening } from "@/components/sets/mark-opened";
import { requireUser } from "@/lib/auth/session";
import { getFolder, listFolders } from "@/lib/db/folders";

export const metadata: Metadata = { title: "Library · Flashcards" };

type Params = Promise<{ folderId: string }>;

export default function FolderPage({ params }: { params: Params }) {
  return (
    <Suspense
      fallback={
        <>
          <div className="mb-4 h-8 w-48 animate-pulse rounded-md bg-muted" />
          <SetListSkeleton />
        </>
      }
    >
      <FolderSets params={params} />
    </Suspense>
  );
}

async function FolderSets({ params }: { params: Params }) {
  const { folderId } = await params;
  const user = await requireUser(`/library/folders/${folderId}`);
  // Another user's folder looks exactly like a missing one.
  const [folder, folders] = await Promise.all([
    getFolder(user.id, folderId),
    listFolders(user.id),
  ]);
  if (!folder) notFound();

  return (
    <>
      <RefreshAfterOpening />
      <div className="mb-4 flex items-center gap-2">
        <h1 className="min-w-0 truncate text-2xl font-semibold">
          {folder.name}
        </h1>
        <FolderActions
          folder={{
            id: folder.id,
            name: folder.name,
            isDefault: folder.isDefault,
            sets: folder.sets.map(({ id, title }) => ({ id, title })),
          }}
          otherFolders={folders.filter((other) => other.id !== folder.id)}
        />
      </div>
      <SetList
        sets={folder.sets.map((set) => ({
          id: set.id,
          title: set.title,
          pairCount: set._count.pairs,
          folderId: folder.id,
          isPublic: set.isPublic,
          shareToken: set.shareToken,
          openedAt: set.lastOpenedAt.toISOString(),
          editedAt: set.updatedAt.toISOString(),
        }))}
        folders={folders.map(({ id, name }) => ({ id, name }))}
        emptyMessage="This folder has no sets yet."
        emptyHint="Add a set here, or move one in from another folder."
        createHref={`/sets/new?${new URLSearchParams({ folder: folder.id })}`}
      />
    </>
  );
}
