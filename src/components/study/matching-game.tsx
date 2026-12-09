"use client";

import { RotateCcw, Settings2 } from "lucide-react";
import { useEffect, useId, useMemo, useReducer, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  MAX_PER_ROUND,
  MIN_PER_ROUND,
  type MatchingAction,
  type MatchingState,
  type Side,
  includedCount,
  isFinished,
  isRoundComplete,
  matchingReducer,
  nextRoundSize,
  pairKeys,
  roundsTotal,
  shuffleOrders,
  startMatching,
} from "@/lib/study/matching";
import { cn } from "@/lib/utils";
import type { Flashcard } from "./flashcard-deck";

/** How long a wrong pair flashes red, and the pause before a new round. */
const WRONG_FLASH_MS = 700;
const NEXT_ROUND_MS = 900;

/** Where this browser remembers the pairs-per-round setting. */
const STORAGE_KEY = "flashcards:matching-per-round";

function loadPerRound() {
  try {
    const value = Number(localStorage.getItem(STORAGE_KEY));
    return Number.isFinite(value) && value > 0 ? value : undefined;
  } catch {
    return undefined; // Storage blocked (e.g. some private modes).
  }
}

function savePerRound(perRound: number) {
  try {
    localStorage.setItem(STORAGE_KEY, String(perRound));
  } catch {
    // Not remembered, but still used for this visit.
  }
}

// The game starts as null and is shuffled after the first render: the
// server can't shuffle the same way the browser will, and showing the
// unshuffled order first would give the answers away.
type Action = MatchingAction | { type: "init"; state: MatchingState };

function reducer(state: MatchingState | null, action: Action) {
  if (action.type === "init") return action.state;
  return state && matchingReducer(state, action);
}

/**
 * Matching mode: click a term, then its definition (see
 * src/lib/study/matching.ts for the rules). Pairs fade out as they're
 * matched; the next round starts on its own once a round is cleared.
 * Settings (pairs per round, which pairs) apply from the next round.
 */
export function MatchingGame({ cards }: { cards: Flashcard[] }) {
  const [state, dispatch] = useReducer(reducer, null);
  const keys = useMemo(() => pairKeys(cards), [cards]);
  const boardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dispatch({
      type: "init",
      state: startMatching(keys, shuffleOrders(keys.length, Math.random), {
        perRound: loadPerRound(),
      }),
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
  const roundNumber = state?.roundNumber;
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
  }, [roundNumber, matchedCount]);

  if (!state) {
    return <div className="h-64 animate-pulse rounded-lg bg-muted" />;
  }

  const restart = () =>
    dispatch({
      type: "restart",
      shuffle: shuffleOrders(keys.length, Math.random),
    });
  const settings = (
    <Settings
      cards={cards}
      state={state}
      dispatch={dispatch}
      onRestart={restart}
    />
  );

  if (isFinished(state)) {
    const { mistakes } = state;
    const pairs = state.done.length;
    return (
      <div className="grid gap-4">
        {settings}
        <div className="grid gap-4 rounded-xl border bg-card p-6">
          <h2 className="text-xl font-semibold">All matched</h2>
          <p role="status">
            You matched all {pairs} {pairs === 1 ? "pair" : "pairs"}{" "}
            {mistakes === 0
              ? "with no mistakes"
              : `with ${mistakes} ${mistakes === 1 ? "mistake" : "mistakes"}`}
            .
          </p>
          <Button
            variant="outline"
            autoFocus
            className="justify-self-start"
            onClick={restart}
          >
            <RotateCcw aria-hidden /> Play again
          </Button>
        </div>
      </div>
    );
  }

  const current = state.current!;
  const rounds = roundsTotal(state);
  const lastRound = state.roundNumber === rounds;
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
      {settings}
      <div className="flex items-center justify-between gap-4 text-sm text-muted-foreground">
        <span>
          Round {state.roundNumber} of {rounds}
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

const PER_ROUND_OPTIONS = Array.from(
  { length: MAX_PER_ROUND - MIN_PER_ROUND + 1 },
  (_, i) => MIN_PER_ROUND + i,
);

/**
 * A "Settings" button that opens a panel: pairs per round, and which
 * pairs to include. Changes apply from the next round; the panel says how
 * big that round will be.
 */
function Settings({
  cards,
  state,
  dispatch,
  onRestart,
}: {
  cards: Flashcard[];
  state: MatchingState;
  dispatch: (action: Action) => void;
  onRestart: () => void;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const selectId = useId();
  const next = nextRoundSize(state);
  const included = includedCount(state);

  return (
    <div className="grid gap-3">
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="justify-self-end"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
      >
        <Settings2 aria-hidden /> Settings
      </Button>
      {open && (
        <section
          id={panelId}
          aria-label="Matching settings"
          className="grid gap-4 rounded-xl border bg-card p-4"
        >
          <p className="text-sm text-muted-foreground">
            Changes apply from the next round, or restart to use them now.{" "}
            <span aria-live="polite">
              {next > 0
                ? `The next round will have ${next} ${next === 1 ? "pair" : "pairs"}.`
                : "No pairs are left after this round, so the game will end."}
            </span>
          </p>

          <div className="flex items-center gap-2">
            <label htmlFor={selectId} className="text-sm font-medium">
              Pairs per round
            </label>
            <select
              id={selectId}
              value={state.perRound}
              onChange={(event) => {
                const perRound = Number(event.target.value);
                dispatch({ type: "setPerRound", perRound });
                savePerRound(perRound);
              }}
              className="h-9 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {PER_ROUND_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>

          <fieldset className="grid gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <legend className="text-sm font-medium">
                Pairs to include{" "}
                <span className="font-normal text-muted-foreground">
                  ({included} of {cards.length})
                </span>
              </legend>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={included === cards.length}
                onClick={() => dispatch({ type: "includeAll" })}
              >
                Select all
              </Button>
            </div>
            <ul className="grid max-h-64 gap-1 overflow-y-auto rounded-lg border p-2">
              {cards.map((card, index) => {
                const checked = state.included[index];
                return (
                  <li key={card.id}>
                    <label className="flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted">
                      <input
                        type="checkbox"
                        checked={checked}
                        // One pair always stays included.
                        disabled={checked && included === 1}
                        onChange={() =>
                          dispatch({ type: "toggleCard", card: index })
                        }
                        className="mt-0.5 size-4 shrink-0 accent-foreground"
                      />
                      <span className="grid min-w-0 gap-0.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-3">
                        <span className="font-medium break-words">
                          {card.term}
                        </span>
                        <span className="break-words text-muted-foreground">
                          {card.definition}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </fieldset>

          <Button
            type="button"
            variant="outline"
            className="justify-self-start"
            onClick={onRestart}
          >
            <RotateCcw aria-hidden /> Restart game with these settings
          </Button>
        </section>
      )}
    </div>
  );
}
