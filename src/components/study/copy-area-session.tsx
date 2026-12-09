"use client";

import { Check, RotateCcw } from "lucide-react";
import { useEffect, useId, useReducer, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isCorrectAnswer } from "@/lib/study/answers";
import {
  copyAreaReducer,
  isDone,
  isTermShown,
  msUntilShown,
  startCopyArea,
} from "@/lib/study/copy-area";
import { cn } from "@/lib/utils";
import { answerInputProps } from "./answer-parts";
import type { Flashcard } from "./flashcard-deck";

/**
 * Copy Area mode: type each term out. The term hides while you type and
 * shows again after a pause (see src/lib/study/copy-area.ts), so you
 * write it from memory but can look when stuck. The box turns green when
 * it matches; then Next.
 */
export function CopyAreaSession({ cards }: { cards: Flashcard[] }) {
  const [state, dispatch] = useReducer(
    copyAreaReducer,
    cards.length,
    startCopyArea,
  );
  const [typed, setTyped] = useState("");
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const card = cards[state.position];
  const shown = isTermShown(state);

  // Show the term again when the timer runs out. Each keystroke moves the
  // deadline, which replaces this timeout with a new one.
  useEffect(() => {
    const wait = msUntilShown(state, Date.now());
    if (wait === null) return;
    const timeout = setTimeout(
      () => dispatch({ type: "expire", now: Date.now() }),
      wait,
    );
    return () => clearTimeout(timeout);
  }, [state]);

  // The box has focus for each new card.
  useEffect(() => {
    if (!state.correct) inputRef.current?.focus();
  }, [state.position, state.correct]);

  if (isDone(state) || !card) {
    return (
      <div className="grid gap-4 rounded-xl border bg-card p-6">
        <h2 className="text-xl font-semibold">All done</h2>
        <p role="status">
          You copied all {cards.length} {cards.length === 1 ? "term" : "terms"}.
        </p>
        <Button
          variant="outline"
          autoFocus
          className="justify-self-start"
          onClick={() => dispatch({ type: "restart" })}
        >
          <RotateCcw aria-hidden /> Start over
        </Button>
      </div>
    );
  }

  const last = state.position + 1 === cards.length;
  return (
    <div className="grid gap-4">
      <div className="text-sm text-muted-foreground">
        Card {state.position + 1} of {cards.length}
      </div>
      <div
        className="h-1 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label="Progress"
        aria-valuemin={0}
        aria-valuemax={cards.length}
        aria-valuenow={state.position}
      >
        <div
          className="h-full bg-foreground/70 transition-[width] motion-reduce:transition-none"
          style={{ width: `${(state.position / cards.length) * 100}%` }}
        />
      </div>

      <section
        aria-label="Term"
        className="relative flex min-h-40 flex-col rounded-xl border bg-card p-6 shadow-sm"
      >
        <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Term
        </span>
        {/* Hidden with visibility, so the card keeps its size. */}
        <p
          className={cn(
            "m-auto py-4 text-center text-xl break-words whitespace-pre-line sm:text-2xl",
            !shown && "invisible",
          )}
        >
          {card.term}
        </p>
        {!shown && (
          <p className="absolute inset-0 m-auto flex items-center justify-center text-sm text-muted-foreground">
            Hidden while you type
          </p>
        )}
        <p className="text-center text-sm break-words whitespace-pre-line text-muted-foreground">
          {card.definition}
        </p>
      </section>

      <div className="grid gap-2">
        <label htmlFor={inputId} className="text-sm font-medium">
          Type the term
        </label>
        <Input
          ref={inputRef}
          id={inputId}
          value={typed}
          readOnly={state.correct}
          onChange={(event) => {
            const text = event.target.value;
            setTyped(text);
            dispatch({
              type: "type",
              correct: isCorrectAnswer(text, card.term),
              now: Date.now(),
            });
          }}
          {...answerInputProps}
          className={cn(
            "h-11 text-base",
            state.correct &&
              "border-green-600 focus-visible:border-green-600 focus-visible:ring-green-600/30",
          )}
        />
      </div>

      <div className="flex min-h-9 items-center justify-between gap-2">
        <p role="status" className="flex items-center gap-2 font-medium">
          {state.correct && (
            <>
              <Check aria-hidden className="size-4 text-green-600" />
              Correct!
            </>
          )}
        </p>
        {state.correct && (
          <Button
            autoFocus
            onClick={() => {
              setTyped("");
              dispatch({ type: "next" });
            }}
          >
            {last ? "Finish" : "Next"}
          </Button>
        )}
      </div>
    </div>
  );
}
