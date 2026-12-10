import {
  ArrowLeft,
  BookOpen,
  ClipboardCheck,
  Copy,
  Layers,
  PenLine,
  Puzzle,
  SquarePen,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DeleteSetButton } from "@/components/sets/delete-set-button";
import { MarkOpened } from "@/components/sets/mark-opened";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser, requireUser } from "@/lib/auth/session";
import { getSet } from "@/lib/db/sets";
import {
  STUDY_MODES,
  studyModeHref,
  type StudyModeSlug,
} from "@/lib/study/modes";

type Params = Promise<{ setId: string }>;

// The set title is per-user data; the page's own Suspense'd content lets the
// rest of the page prerender while this streams in (Cache Components).
export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { setId } = await params;
  const user = await getCurrentUser();
  const set = user ? await getSet(user.id, setId) : null;
  return { title: set ? `${set.title} · Flashcards` : "Set · Flashcards" };
}

const MODE_ICONS: Record<StudyModeSlug, LucideIcon> = {
  flashcards: Layers,
  learn: BookOpen,
  "copy-area": Copy,
  written: PenLine,
  matching: Puzzle,
  test: ClipboardCheck,
};

export default function SetOverviewPage({ params }: { params: Params }) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-6">
      <Suspense
        fallback={
          <>
            <div className="mb-4 h-5 w-24 animate-pulse rounded bg-muted" />
            <div className="mb-6 h-8 w-64 animate-pulse rounded-md bg-muted" />
            <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {STUDY_MODES.map((mode) => (
                <div
                  key={mode.slug}
                  className="h-20 animate-pulse rounded-lg bg-muted"
                />
              ))}
            </div>
            <div className="h-64 animate-pulse rounded-lg bg-muted" />
          </>
        }
      >
        <SetOverview params={params} />
      </Suspense>
    </main>
  );
}

async function SetOverview({ params }: { params: Params }) {
  const { setId } = await params;
  const user = await requireUser(`/sets/${setId}`);
  // Another user's set looks exactly like a missing one.
  const set = await getSet(user.id, setId);
  if (!set) notFound();
  const count = set.pairs.length;

  return (
    <>
      <MarkOpened setId={set.id} />
      <Link
        href={`/library/folders/${set.folder.id}`}
        className="mb-4 flex w-fit max-w-full items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft aria-hidden className="size-4 shrink-0" />
        <span className="min-w-0 truncate">{set.folder.name}</span>
      </Link>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold wrap-anywhere">{set.title}</h1>
          <p className="text-sm text-muted-foreground">
            {count} {count === 1 ? "term" : "terms"}
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href={`/sets/${set.id}/edit`}
            className={buttonVariants({ variant: "outline" })}
          >
            <SquarePen aria-hidden /> Edit
          </Link>
          <DeleteSetButton
            set={{ id: set.id, title: set.title, pairCount: count }}
          />
        </div>
      </div>

      <nav aria-label="Study modes" className="mb-8">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {STUDY_MODES.map((mode) => {
            const Icon = MODE_ICONS[mode.slug];
            return (
              <li key={mode.slug}>
                <Link
                  href={studyModeHref(set.id, mode.slug)}
                  className="flex h-full flex-col gap-1 rounded-lg border bg-card p-3 transition-colors hover:border-foreground/30 hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <Icon aria-hidden className="size-4 shrink-0" />
                    {mode.name}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {mode.description}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <h2 className="mb-3 text-lg font-semibold">Terms in this set</h2>
      {count === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          This set has no terms yet.{" "}
          <Link
            href={`/sets/${set.id}/edit`}
            className="underline underline-offset-3"
          >
            Add some
          </Link>
          .
        </p>
      ) : (
        <ol aria-label="Terms" className="grid grid-cols-1 gap-2">
          {set.pairs.map((pair) => (
            <li
              key={pair.id}
              className="grid grid-cols-1 gap-1 rounded-lg border bg-card px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-6"
            >
              <span className="font-medium wrap-anywhere">{pair.term}</span>
              <span className="wrap-anywhere whitespace-pre-line text-muted-foreground">
                {pair.definition}
              </span>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
