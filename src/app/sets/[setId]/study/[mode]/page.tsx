import { DynamicMarker } from "@/components/dynamic-marker";
import { ThemeSwitch } from "@/components/theme";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { MarkOpened } from "@/components/sets/mark-opened";
import { CopyAreaSession } from "@/components/study/copy-area-session";
import { LearnSession } from "@/components/study/learn-session";
import { MatchingGame } from "@/components/study/matching-game";
import { TestSetup } from "@/components/study/test-setup";
import { WrittenSession } from "@/components/study/written-session";
import { SharedGuard } from "@/components/sets/shared-guard";
import { VisitorHeader } from "@/components/sets/visitor-header";
import { getCurrentUser } from "@/lib/auth/session";
import { requireViewableSet } from "@/lib/auth/viewing";
import { getViewableSet } from "@/lib/db/sets";
import { getCopyAreaSeconds } from "@/lib/db/users";
import { findStudyMode } from "@/lib/study/modes";

type Params = Promise<{ setId: string; mode: string }>;
type SearchParams = Promise<{ focus?: string | string[] }>;

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { setId, mode } = await params;
  const user = await getCurrentUser();
  const set = await getViewableSet(user?.id ?? null, setId);
  const name = findStudyMode(mode)?.name ?? "Study";
  return {
    title: set ? `${name}: ${set.title} · Flashcards` : `${name} · Flashcards`,
  };
}

// One page for every study mode.
export default function StudyModePage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-6">
      <Suspense
        fallback={<div className="h-40 animate-pulse rounded-lg bg-muted" />}
      >
        <StudyMode params={params} searchParams={searchParams} />
      </Suspense>
      <DynamicMarker />
    </main>
  );
}

async function StudyMode({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { setId, mode: slug } = await params;
  // Flashcards used to be a mode of their own; now they're on the set page.
  if (slug === "flashcards") redirect(`/sets/${setId}`);
  const mode = findStudyMode(slug);
  if (!mode) notFound();
  const { user, set } = await requireViewableSet(
    setId,
    `/sets/${setId}/study/${slug}`,
  );
  const version = set.updatedAt.toISOString();
  const cards = set.pairs.map(
    ({ id, term, definition, matchCase, matchAccents }) => ({
      id,
      term,
      definition,
      matchCase,
      matchAccents,
    }),
  );

  // Copy Area can be limited to some cards ("Focus on incorrect").
  const { focus } = mode.slug === "copy-area" ? await searchParams : {};
  const wanted = new Set(typeof focus === "string" ? focus.split(",") : []);
  const focused = cards.filter((card) => wanted.has(card.id));

  const content = (
    <>
      {set.isOwner ? <MarkOpened setId={set.id} /> : null}
      <div className="mb-4 flex items-center justify-between gap-2">
        <Link
          href={`/sets/${set.key}`}
          className="flex w-fit max-w-full min-w-0 items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden className="size-4 shrink-0" />
          <span className="min-w-0 truncate">{set.title}</span>
        </Link>
        <ThemeSwitch className="-my-1.5 ml-auto shrink-0" />
      </div>
      <h1 className="mb-4 text-2xl font-semibold">{mode.name}</h1>
      {set.pairs.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          This set has no terms to study yet.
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
      ) : mode.slug === "learn" ? (
        // Keyed by the set's version: after an edit, start afresh rather
        // than keep a position in the old cards.
        <LearnSession key={version} cards={cards} />
      ) : mode.slug === "written" ? (
        <WrittenSession key={version} cards={cards} />
      ) : mode.slug === "copy-area" ? (
        <>
          {focused.length > 0 && (
            <p className="mb-4 text-sm text-muted-foreground">
              Only the {focused.length}{" "}
              {focused.length === 1 ? "card" : "cards"} you missed.{" "}
              <Link
                href={`/sets/${set.key}/study/copy-area`}
                className="underline underline-offset-3"
              >
                Copy every card
              </Link>
            </p>
          )}
          <CopyAreaSession
            key={`${version}:${focused.map((card) => card.id).join()}`}
            cards={focused.length > 0 ? focused : cards}
            savedSeconds={user ? await getCopyAreaSeconds(user.id) : null}
          />
        </>
      ) : mode.slug === "matching" ? (
        <MatchingGame key={version} cards={cards} />
      ) : (
        <TestSetup key={version} cards={cards} setId={set.key} />
      )}
    </>
  );

  if (set.isOwner) return content;
  return (
    <>
      {user ? null : <VisitorHeader returnTo={`/sets/${set.key}`} />}
      <SharedGuard token={set.key}>{content}</SharedGuard>
    </>
  );
}
