"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useMemo, useReducer, useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  type MatchingAction,
  type MatchingState,
  PAIRS_PER_ROUND,
  type Side,
  currentRound,
  isFinished,
  isRoundComplete,
  matchingReducer,
  pairKeys,
  planMatching,
  startMatching,
} from "@/lib/study/matching";
import { cn } from "@/lib/utils";
import type { Flashcard } from "./flashcard-deck";

/** How long a wrong pair flashes red, and the pause before a new round. */
const WRONG_FLASH_MS = 700;
const NEXT_ROUND_MS = 900;

// The game starts as null and is shuffled after the first render: the
// server can't shuffle the same way the browser will, and showing the
// unshuffled order first would give the answers away.
function reducer(state: MatchingState | null, action: MatchingAction) {
  if (action.type === "restart") return startMatching(action.plan);
  return state && matchingReducer(state, action);
}

/**
 * Matching mode: click a term, then its definition (see
 * src/lib/study/matching.ts for the rules). Pairs fade out as they're
 * matched; the next round starts on its own once a round is cleared.
 */
export function MatchingGame({ cards }: { cards: Flashcard[] }) {
  const [state, dispatch] = useReducer(reducer, null);
  const keys = useMemo(() => pairKeys(cards), [cards]);
  const boardRef = useRef<HTMLDivElement>(null);

  function newGame() {
    dispatch({
      type: "restart",
      plan: planMatching(keys, PAIRS_PER_ROUND, Math.random),
    });
  }

  useEffect(() => {
    dispatch({
      type: "restart",
      plan: planMatching(keys, PAIRS_PER_ROUND, Math.random),
    });
  }, [keys]);

  const wrong = state?.wrong ?? null;
  useEffect(() => {
    if (!wrong) return;
    const timeout = setTimeout(
      () => dispatch({ type: "clearWrong" }),
      WRONG_FLASH_MS,
    );
    return () => clearTimeout(timeout);
  }, [wrong]);

  const roundComplete = state !== null && isRoundComplete(state);
  useEffect(() => {
    if (!roundComplete) return;
    const timeout = setTimeout(
      () => dispatch({ type: "nextRound" }),
      NEXT_ROUND_MS,
    );
    return () => clearTimeout(timeout);
  }, [roundComplete]);

  // A matched item hides, so if it had focus (keyboard play), move focus
  // to the first term still showing rather than lose it to the page.
  const round = state?.round;
  const matchedCount = state?.matchedTerms.length;
  useEffect(() => {
    const active = document.activeElement;
    const lost =
      active === document.body ||
      (active instanceof HTMLButtonElement && active.disabled);
    if (!lost) return;
    boardRef.current
      ?.querySelector<HTMLButtonElement>("button:not(:disabled)")
      ?.focus();
  }, [round, matchedCount]);

  if (!state) {
    return <div className="h-64 animate-pulse rounded-lg bg-muted" />;
  }

  if (isFinished(state)) {
    const { mistakes } = state;
    return (
      <div className="grid gap-4 rounded-xl border bg-card p-6">
        <h2 className="text-xl font-semibold">All matched</h2>
        <p role="status">
          You matched all {cards.length} {cards.length === 1 ? "pair" : "pairs"}{" "}
          {mistakes === 0
            ? "with no mistakes"
            : `with ${mistakes} ${mistakes === 1 ? "mistake" : "mistakes"}`}
          .
        </p>
        <Button
          variant="outline"
          autoFocus
          className="justify-self-start"
          onClick={newGame}
        >
          <RotateCcw aria-hidden /> Play again
        </Button>
      </div>
    );
  }

  const current = currentRound(state)!;
  const rounds = state.plan.rounds.length;
  const lastRound = state.round + 1 === rounds;
  const message = roundComplete
    ? lastRound
      ? "All pairs matched!"
      : "Round complete! Next round coming up."
    : wrong
      ? "Not a match. Try another term for that definition."
      : "";

  function item(side: Side, card: number) {
    const matched = (
      side === "term" ? state!.matchedTerms : state!.matchedDefinitions
    ).includes(card);
    const selected =
      (side === "term" ? state!.selectedTerm : state!.selectedDefinition) ===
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
          "min-h-14 cursor-pointer rounded-lg border bg-card p-3 text-left break-words whitespace-pre-line shadow-xs outline-none",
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
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-4 text-sm text-muted-foreground">
        <span>
          Round {state.round + 1} of {rounds}
        </span>
        <span>
          {state.matchedTerms.length} of {current.terms.length} matched
          {state.mistakes > 0 &&
            ` · ${state.mistakes} ${state.mistakes === 1 ? "mistake" : "mistakes"}`}
        </span>
      </div>
      <p
        role="status"
        className={cn(
          "min-h-5 text-sm font-medium",
          wrong && !roundComplete ? "text-destructive" : "text-green-700",
        )}
      >
        {message}
      </p>
      <div ref={boardRef} className="grid grid-cols-2 gap-3 sm:gap-4">
        <div
          role="group"
          aria-label="Terms"
          className="grid content-start gap-2"
        >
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
    </div>
  );
}
