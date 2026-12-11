import { ThemeSwitch } from "@/components/theme";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SetEditor } from "@/components/sets/set-editor";
import { requireUser } from "@/lib/auth/session";
import { listFolders } from "@/lib/db/folders";

export const metadata: Metadata = { title: "Create set · Flashcards" };

type SearchParams = Promise<{ folder?: string | string[] }>;

export default function NewSetPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-6">
      <div className="mb-4 flex items-center justify-between gap-2">
        <Link
          href="/library"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden className="size-4" /> Library
        </Link>
        <ThemeSwitch className="-my-1.5 ml-auto shrink-0" />
      </div>
      <h1 className="mb-6 text-2xl font-semibold">Create set</h1>
      <Suspense
        fallback={<div className="h-96 animate-pulse rounded-lg bg-muted" />}
      >
        <NewSet searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function NewSet({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser("/sets/new");
  const [{ folder }, folders] = await Promise.all([
    searchParams,
    listFolders(user.id),
  ]);
  // ?folder= preselects the folder the user came from; anything else (or
  // another user's folder ID) falls back to the default folder, or failing
  // that the first one.
  const fromFolder = folders.find((f) => f.id === folder)?.id;
  const fallback = folders.find((f) => f.isDefault) ?? folders[0];
  const defaultFolderId = fromFolder ?? fallback?.id ?? "";

  return (
    <SetEditor
      folders={folders.map(({ id, name }) => ({ id, name }))}
      defaultFolderId={defaultFolderId}
      cancelHref={fromFolder ? `/library/folders/${fromFolder}` : "/library"}
    />
  );
}
