"use client";

import { ChevronLeft, ChevronRight, RefreshCw, RotateCcw } from "lucide-react";
import { useEffect, useReducer } from "react";
import { Button } from "@/components/ui/button";
import {
  deckActionForKey,
  deckReducer,
  startDeck,
} from "@/lib/study/flashcards";
import type { AnswerChecks } from "@/lib/study/answers";
import { cn } from "@/lib/utils";

export type Flashcard = {
  id: string;
  term: string;
  definition: string;
} & AnswerChecks;

/** Keys typed into these go to the field, not the deck. */
function isTextField(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

/** Buttons and links handle Space/Enter themselves (e.g. the card flips). */
function isInteractive(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    target.closest("button, a, [role=button]") !== null
  );
}

/**
 * Flashcards mode: one card at a time. Click the card, or press Space or
 * Enter, to flip it; ← and → move between cards.
 */
export function FlashcardDeck({ cards }: { cards: Flashcard[] }) {
  const [state, dispatch] = useReducer(deckReducer, cards.length, startDeck);
  const card = cards[state.index];
  const isFirst = state.index === 0;
  const isLast = state.index === cards.length - 1;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey) return;
      if (event.metaKey || isTextField(event.target)) return;
      const action = deckActionForKey(event.key);
      if (!action) return;
      if (action.type === "flip") {
        // Let a focused button or link act on its own key press, and don't
        // flip over and over while the key is held down.
        if (isInteractive(event.target) || event.repeat) return;
      }
      event.preventDefault(); // Space would scroll, arrows too.
      dispatch(action);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (!card) return null;
  const side = state.flipped ? "Definition" : "Term";

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>
          Card {state.index + 1} of {cards.length}
        </span>
        <span className="hidden sm:inline">Space to flip · ← → to move</span>
      </div>
      <div
        className="h-1 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label="Progress"
        aria-valuemin={1}
        aria-valuemax={cards.length}
        aria-valuenow={state.index + 1}
      >
        <div
          className="h-full bg-foreground/70 transition-[width] motion-reduce:transition-none"
          style={{ width: `${((state.index + 1) / cards.length) * 100}%` }}
        />
      </div>

      {/* Screen readers hear which card and side is showing. */}
      <p className="sr-only" aria-live="polite">
        Card {state.index + 1} of {cards.length}, {side.toLowerCase()} side
      </p>

      <button
        type="button"
        onClick={() => dispatch({ type: "flip" })}
        className="group h-72 rounded-xl [perspective:1200px] focus-visible:outline-none sm:h-80"
      >
        {/* The name comes from this text, not from an aria-label: a label
            would have to repeat the faces' visible text to be allowed. */}
        <span className="sr-only">
          {`${side}: ${state.flipped ? card.definition : card.term}. Click to flip.`}
        </span>
        {/* A new element per card: moving shows the next card term-side up
            at once, instead of animating back over and revealing its
            definition on the way. */}
        <div
          key={state.index}
          className={cn(
            "relative size-full transition-transform duration-500 [transform-style:preserve-3d] motion-reduce:transition-none",
            state.flipped && "[transform:rotateY(180deg)]",
          )}
        >
          <CardFace label="Term" text={card.term} hidden={state.flipped} />
          <CardFace
            label="Definition"
            text={card.definition}
            hidden={!state.flipped}
            back
          />
        </div>
      </button>

      <div className="flex items-center justify-between gap-2">
        <Button
          variant="outline"
          onClick={() => dispatch({ type: "previous" })}
          disabled={isFirst}
        >
          <ChevronLeft aria-hidden /> Previous
        </Button>
        <Button variant="ghost" onClick={() => dispatch({ type: "flip" })}>
          <RefreshCw aria-hidden /> Flip
        </Button>
        {isLast ? (
          <Button
            variant="outline"
            onClick={() => dispatch({ type: "restart" })}
            disabled={cards.length === 1}
          >
            <RotateCcw aria-hidden /> Start over
          </Button>
        ) : (
          <Button variant="outline" onClick={() => dispatch({ type: "next" })}>
            Next <ChevronRight aria-hidden />
          </Button>
        )}
      </div>
    </div>
  );
}

function CardFace({
  label,
  text,
  hidden,
  back = false,
}: {
  label: string;
  text: string;
  hidden: boolean;
  back?: boolean;
}) {
  return (
    <div
      aria-hidden
      className={cn(
        "absolute inset-0 flex flex-col rounded-xl border bg-card p-6 shadow-sm [backface-visibility:hidden] group-hover:border-foreground/30 group-focus-visible:ring-3 group-focus-visible:ring-ring/50",
        back && "[transform:rotateY(180deg)]",
        // Without 3D support (or with reduced motion) only one face shows.
        hidden && "motion-reduce:invisible",
      )}
    >
      <span className="text-left text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </span>
      {/* Long text scrolls; short text sits in the middle. */}
      <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
        <p className="flex min-h-full items-center justify-center text-center text-2xl leading-snug wrap-anywhere whitespace-pre-line sm:text-3xl">
          {text}
        </p>
      </div>
    </div>
  );
}
