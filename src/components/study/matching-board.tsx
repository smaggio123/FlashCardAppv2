"use client";

import { useEffect, useRef } from "react";
import {
  type MatchingAction,
  type MatchingState,
  type Side,
} from "@/lib/study/matching";
import { cn } from "@/lib/utils";
import type { Flashcard } from "./flashcard-deck";

/** How long a wrong pair flashes red. */
const WRONG_FLASH_MS = 700;

/** What to tell screen readers after a wrong pair. */
export const NOT_A_MATCH = "Not a match. Try another term for that definition.";

/**
 * The two columns of a matching round: terms on the left, definitions on
 * the right, played by `matchingReducer` (see src/lib/study/matching.ts).
 * Shared by Matching mode and Test mode's matching questions, so they
 * look and play the same. The state's current round is what's shown.
 */
export function MatchingBoard({
  state,
  cards,
  dispatch,
}: {
  state: MatchingState;
  cards: Flashcard[];
  dispatch: (action: MatchingAction) => void;
}) {
  const boardRef = useRef<HTMLDivElement>(null);
  const current = state.current;
  const wrong = state.wrong;

  // A wrong pair flashes red, then clears.
  useEffect(() => {
    if (!wrong) return;
    const timeout = setTimeout(
      () => dispatch({ type: "clearWrong" }),
      WRONG_FLASH_MS,
    );
    return () => clearTimeout(timeout);
  }, [wrong, dispatch]);

  // A matched item hides, so if it had focus (keyboard play), move focus
  // to the first term still showing rather than lose it to the page.
  const roundNumber = state.roundNumber;
  const matchedCount = state.matchedTerms.length;
  useEffect(() => {
    const active = document.activeElement;
    const lost =
      active === document.body ||
      (active instanceof HTMLButtonElement && active.disabled);
    if (!lost) return;
    boardRef.current
      ?.querySelector<HTMLButtonElement>("button:not(:disabled)")
      ?.focus();
  }, [roundNumber, matchedCount]);

  if (!current) return null;

  function item(side: Side, card: number) {
    const matched = (
      side === "term" ? state.matchedTerms : state.matchedDefinitions
    ).includes(card);
    const selected =
      (side === "term" ? state.selectedTerm : state.selectedDefinition) ===
      card;
    const isWrong = wrong !== null && wrong[side] === card;
    return (
      <button
        key={card}
        type="button"
        disabled={matched}
        aria-pressed={selected}
        onClick={() => dispatch({ type: "select", side, card })}
        className={cn(
          "min-h-14 cursor-pointer rounded-lg border bg-card p-3 text-left wrap-anywhere whitespace-pre-line shadow-xs outline-none",
          "transition-[opacity,visibility,background-color,border-color] duration-300 motion-reduce:transition-none",
          "hover:border-foreground/40 focus-visible:ring-3 focus-visible:ring-ring/50",
          side === "term" ? "font-medium" : "text-sm",
          selected && "border-foreground bg-muted ring-2 ring-foreground/20",
          isWrong && "border-destructive bg-destructive/10",
          // Fades out: green first, then gone (and out of the tab order).
          matched &&
            "invisible border-green-600 bg-green-50 opacity-0 dark:bg-green-950",
        )}
      >
        {side === "term" ? cards[card].term : cards[card].definition}
      </button>
    );
  }

  return (
    <div ref={boardRef} className="grid grid-cols-2 gap-3 sm:gap-4">
      <div role="group" aria-label="Terms" className="grid content-start gap-2">
        <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Terms
        </span>
        {current.terms.map((card) => item("term", card))}
      </div>
      <div
        role="group"
        aria-label="Definitions"
        className="grid content-start gap-2"
      >
        <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Definitions
        </span>
        {current.definitions.map((card) => item("definition", card))}
      </div>
    </div>
  );
}
