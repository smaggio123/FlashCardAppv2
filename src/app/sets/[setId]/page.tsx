import { DynamicMarker } from "@/components/dynamic-marker";
import { ThemeSwitch } from "@/components/theme";
import {
  ArrowLeft,
  BookOpen,
  ClipboardCheck,
  Copy,
  PenLine,
  Puzzle,
  SquarePen,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DeleteSetButton } from "@/components/sets/delete-set-button";
import { MarkOpened } from "@/components/sets/mark-opened";
import { FlashcardDeck } from "@/components/study/flashcard-deck";
import { SetTerms } from "@/components/sets/set-terms";
import { SharedGuard } from "@/components/sets/shared-guard";
import { listFolders } from "@/lib/db/folders";
import { buttonVariants } from "@/components/ui/button";
import { SaveCopyButton } from "@/components/sets/save-copy-button";
import { ShareButton } from "@/components/sets/share-button";
import { VisitorHeader } from "@/components/sets/visitor-header";
import { getCurrentUser } from "@/lib/auth/session";
import { requireViewableSet } from "@/lib/auth/viewing";
import { getViewableSet } from "@/lib/db/sets";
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
  const set = await getViewableSet(user?.id ?? null, setId);
  return { title: set ? `${set.title} · Flashcards` : "Set · Flashcards" };
}

const MODE_ICONS: Record<StudyModeSlug, LucideIcon> = {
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
      <DynamicMarker />
    </main>
  );
}

async function SetOverview({ params }: { params: Params }) {
  const { setId } = await params;
  const { user, set } = await requireViewableSet(setId, `/sets/${setId}`);
  const count = set.pairs.length;

  const folders = user && !set.isOwner ? await listFolders(user.id) : [];
  const returnTo = `/sets/${set.key}`;

  const content = (
    <>
      {set.isOwner ? <MarkOpened setId={set.id} /> : null}
      {user ? (
        <div className="mb-4 flex items-center justify-between gap-2">
          <Link
            href={set.folder ? `/library/folders/${set.folder.id}` : "/library"}
            className="flex w-fit max-w-full min-w-0 items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft aria-hidden className="size-4 shrink-0" />
            <span className="min-w-0 truncate">
              {set.folder?.name ?? "Your library"}
            </span>
          </Link>
          <ThemeSwitch className="-my-1.5 ml-auto shrink-0" />
        </div>
      ) : null}

      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold wrap-anywhere">{set.title}</h1>
          <p className="text-sm text-muted-foreground">
            {count} {count === 1 ? "term" : "terms"}
            {set.isOwner
              ? ` · ${set.isPublic ? "Public" : "Private"}`
              : " · Shared with you"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {set.isOwner ? (
            <>
              <ShareButton
                set={{
                  id: set.id,
                  title: set.title,
                  isPublic: set.isPublic,
                  shareToken: set.shareToken,
                }}
              />
              <Link
                href={`/sets/${set.id}/edit`}
                className={buttonVariants({ variant: "outline" })}
              >
                <SquarePen aria-hidden /> Edit
              </Link>
              <DeleteSetButton
                set={{ id: set.id, title: set.title, pairCount: count }}
              />
            </>
          ) : user ? (
            <SaveCopyButton
              setKey={set.key}
              title={set.title}
              folders={folders.map(({ id, name, isDefault }) => ({
                id,
                name,
                isDefault,
              }))}
            />
          ) : (
            <Link
              href={`/login?${new URLSearchParams({ callbackUrl: returnTo })}`}
              className={buttonVariants({ variant: "outline" })}
            >
              Log in to save a copy
            </Link>
          )}
        </div>
      </div>

      <nav aria-label="Study modes" className="mb-8">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {STUDY_MODES.map((mode) => {
            const Icon = MODE_ICONS[mode.slug];
            return (
              <li key={mode.slug}>
                <Link
                  href={studyModeHref(set.key, mode.slug)}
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

      {count > 0 && (
        <div className="mb-8">
          <FlashcardDeck
            key={set.id}
            setId={set.id}
            cards={set.pairs.map(({ id, term, definition }) => ({
              id,
              term,
              definition,
            }))}
          />
        </div>
      )}

      <h2 className="mb-3 text-lg font-semibold">Terms in this set</h2>
      {count === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          This set has no terms yet.
          {set.isOwner ? (
            <>
              {" "}
              <Link
                href={`/sets/${set.id}/edit`}
                className="underline underline-offset-3"
              >
                Add some
              </Link>
              .
            </>
          ) : null}
        </p>
      ) : (
        <SetTerms
          setId={set.id}
          editable={set.isOwner}
          terms={set.pairs.map(
            ({ id, term, definition, matchCase, matchAccents }) => ({
              id,
              term,
              definition,
              matchCase,
              matchAccents,
            }),
          )}
        />
      )}
    </>
  );

  if (set.isOwner) return content;
  return (
    <>
      {user ? null : <VisitorHeader themeSwitch returnTo={returnTo} />}
      <SharedGuard token={set.key}>{content}</SharedGuard>
    </>
  );
}
