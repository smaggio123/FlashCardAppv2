import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CopyAreaSession } from "@/components/study/copy-area-session";
import { FlashcardDeck } from "@/components/study/flashcard-deck";
import { LearnSession } from "@/components/study/learn-session";
import { MatchingGame } from "@/components/study/matching-game";
import { WrittenSession } from "@/components/study/written-session";
import { getCurrentUser, requireUser } from "@/lib/auth/session";
import { getSet } from "@/lib/db/sets";
import { findStudyMode } from "@/lib/study/modes";

type Params = Promise<{ setId: string; mode: string }>;

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { setId, mode } = await params;
  const user = await getCurrentUser();
  const set = user ? await getSet(user.id, setId) : null;
  const name = findStudyMode(mode)?.name ?? "Study";
  return {
    title: set ? `${name}: ${set.title} · Flashcards` : `${name} · Flashcards`,
  };
}

// One page for every study mode. Modes not built yet show a placeholder
// until their Phase 5/6 step, so the overview's links lead somewhere real.
export default function StudyModePage({ params }: { params: Params }) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-6">
      <Suspense
        fallback={<div className="h-40 animate-pulse rounded-lg bg-muted" />}
      >
        <StudyMode params={params} />
      </Suspense>
    </main>
  );
}

async function StudyMode({ params }: { params: Params }) {
  const { setId, mode: slug } = await params;
  // Sign-in first, so every visit (even to an unknown mode) is per-user.
  const user = await requireUser(`/sets/${setId}/study/${slug}`);
  const mode = findStudyMode(slug);
  if (!mode) notFound();
  const set = await getSet(user.id, setId);
  if (!set) notFound();
  const version = set.updatedAt.toISOString();
  const cards = set.pairs.map(({ id, term, definition }) => ({
    id,
    term,
    definition,
  }));

  return (
    <>
      <Link
        href={`/sets/${set.id}`}
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft aria-hidden className="size-4" /> {set.title}
      </Link>
      <h1 className="mb-4 text-2xl font-semibold">{mode.name}</h1>
      {set.pairs.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          This set has no terms to study yet.{" "}
          <Link
            href={`/sets/${set.id}/edit`}
            className="underline underline-offset-3"
          >
            Add some
          </Link>
          .
        </p>
      ) : mode.slug === "flashcards" ? (
        // Keyed by the set's version: after an edit, start afresh rather
        // than keep a position in the old cards.
        <FlashcardDeck key={version} cards={cards} />
      ) : mode.slug === "learn" ? (
        <LearnSession key={version} cards={cards} />
      ) : mode.slug === "written" ? (
        <WrittenSession key={version} cards={cards} />
      ) : mode.slug === "copy-area" ? (
        <CopyAreaSession key={version} cards={cards} />
      ) : mode.slug === "matching" ? (
        <MatchingGame key={version} cards={cards} />
      ) : (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          {mode.name} isn&apos;t built yet. It arrives in plan step{" "}
          {mode.planStep}.
        </p>
      )}
    </>
  );
}
