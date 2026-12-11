import { ThemeSwitch } from "@/components/theme";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DeleteSetButton } from "@/components/sets/delete-set-button";
import { SetEditor } from "@/components/sets/set-editor";
import { requireUser } from "@/lib/auth/session";
import { listFolders } from "@/lib/db/folders";
import { getSet } from "@/lib/db/sets";

export const metadata: Metadata = { title: "Edit set · Flashcards" };

type Params = Promise<{ setId: string }>;

export default function EditSetPage({ params }: { params: Params }) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-6">
      <Suspense
        fallback={
          <>
            <div className="mb-4 h-5 w-24 animate-pulse rounded bg-muted" />
            <div className="mb-6 h-8 w-48 animate-pulse rounded-md bg-muted" />
            <div className="h-96 animate-pulse rounded-lg bg-muted" />
          </>
        }
      >
        <EditSet params={params} />
      </Suspense>
    </main>
  );
}

async function EditSet({ params }: { params: Params }) {
  const { setId } = await params;
  const user = await requireUser(`/sets/${setId}/edit`);
  // Another user's set looks exactly like a missing one.
  const [set, folders] = await Promise.all([
    getSet(user.id, setId),
    listFolders(user.id),
  ]);
  if (!set) notFound();
  const folderHref = `/library/folders/${set.folder.id}`;

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-2">
        <Link
          href={folderHref}
          className="flex w-fit max-w-full min-w-0 items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden className="size-4 shrink-0" />
          <span className="min-w-0 truncate">{set.folder.name}</span>
        </Link>
        <ThemeSwitch className="-my-1.5 ml-auto shrink-0" />
      </div>
      <div className="mb-6 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Edit set</h1>
        <DeleteSetButton
          set={{ id: set.id, title: set.title, pairCount: set.pairs.length }}
        />
      </div>
      <SetEditor
        folders={folders.map(({ id, name }) => ({ id, name }))}
        defaultFolderId={set.folder.id}
        set={{
          id: set.id,
          title: set.title,
          folderId: set.folder.id,
          version: set.updatedAt.toISOString(),
          pairs: set.pairs.map(
            ({ id, term, definition, matchCase, matchAccents }) => ({
              id,
              term,
              definition,
              matchCase,
              matchAccents,
            }),
          ),
        }}
        cancelHref={folderHref}
      />
    </>
  );
}
