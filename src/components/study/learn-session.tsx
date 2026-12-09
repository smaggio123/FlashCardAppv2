"use client";

import { Check, Eye, RotateCcw, X } from "lucide-react";
import { useEffect, useId, useReducer, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isCorrectAnswer } from "@/lib/study/answers";
import {
  correctCount,
  currentCard,
  isFinished,
  learnReducer,
  startLearn,
} from "@/lib/study/learn";
import { cn } from "@/lib/utils";
import type { Flashcard } from "./flashcard-deck";

/**
 * Learn mode: shows a definition, the user types the term. Check compares
 * it (ignoring case and extra spaces); Show gives up and reveals it. After
 * a miss, the user types the term out, and only a match moves on. After
 * the last card: the score, and a round of just the missed cards.
 */
export function LearnSession({ cards }: { cards: Flashcard[] }) {
  const [state, dispatch] = useReducer(learnReducer, cards.length, startLearn);
  const [typed, setTyped] = useState("");
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const [copy, setCopy] = useState("");
  const [copyMismatch, setCopyMismatch] = useState(false);
  const copyId = useId();
  const copyErrorId = useId();
  const copyRef = useRef<HTMLInputElement>(null);

  const index = currentCard(state);
  const card = index === undefined ? undefined : cards[index];
  const answering = state.status === "answering";
  const missed = state.status === "incorrect" || state.status === "revealed";

  // Keyboard flow: type, Enter to check, then Enter to continue (or, after
  // a miss, type the answer out and Enter).
  useEffect(() => {
    if (isFinished(state)) return;
    if (answering) inputRef.current?.focus();
    else if (missed) copyRef.current?.focus();
    else continueRef.current?.focus();
  }, [state, answering, missed]);

  function check(event: React.FormEvent) {
    event.preventDefault();
    if (!card || !answering || typed.trim() === "") return;
    dispatch({ type: "check", correct: isCorrectAnswer(typed, card.term) });
  }

  function moveOn() {
    setTyped("");
    dispatch({ type: "continue" });
  }

  const copyMatches =
    card !== undefined && missed && isCorrectAnswer(copy, card.term);

  function submitCopy(event: React.FormEvent) {
    event.preventDefault();
    if (!card || copy.trim() === "") return;
    const matches = isCorrectAnswer(copy, card.term);
    if (matches) {
      setTyped("");
      setCopy("");
    }
    setCopyMismatch(!matches);
    dispatch({ type: "copy", matches });
  }

  const roundSize = state.round.length;
  const isPractice = roundSize < state.total;

  if (!card) {
    const score = correctCount(state);
    return (
      <div className="grid gap-4 rounded-xl border bg-card p-6">
        <h2 className="text-xl font-semibold">
          {isPractice ? "Practice round done" : "Round done"}
        </h2>
        <p role="status">
          You got {score} of {roundSize} right.
        </p>
        {state.missed.length > 0 && (
          <div className="grid gap-2">
            <h3 className="text-sm font-medium text-muted-foreground">
              Missed
            </h3>
            <ul aria-label="Missed terms" className="grid gap-1 text-sm">
              {state.missed.map((i) => (
                <li
                  key={cards[i].id}
                  className="grid gap-1 rounded-md bg-muted px-3 py-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-4"
                >
                  <span className="font-medium break-words">
                    {cards[i].term}
                  </span>
                  <span className="break-words whitespace-pre-line text-muted-foreground">
                    {cards[i].definition}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {state.missed.length > 0 && (
            <Button
              autoFocus
              onClick={() => dispatch({ type: "practiceMissed" })}
            >
              Practice missed ({state.missed.length})
            </Button>
          )}
          <Button
            variant="outline"
            autoFocus={state.missed.length === 0}
            onClick={() => dispatch({ type: "restart" })}
          >
            <RotateCcw aria-hidden /> Start over
          </Button>
        </div>
      </div>
    );
  }

  const shown = state.position + 1;
  const nextLabel = shown === roundSize ? "See results" : "Continue";
  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>
          {isPractice ? "Practice: " : ""}Card {shown} of {roundSize}
        </span>
        <span>{correctCount(state)} correct</span>
      </div>
      <div
        className="h-1 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label="Progress"
        aria-valuemin={0}
        aria-valuemax={roundSize}
        aria-valuenow={state.position}
      >
        <div
          className="h-full bg-foreground/70 transition-[width] motion-reduce:transition-none"
          style={{ width: `${(state.position / roundSize) * 100}%` }}
        />
      </div>

      <section
        aria-label="Definition"
        className="flex min-h-40 flex-col rounded-xl border bg-card p-6 shadow-sm"
      >
        <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Definition
        </span>
        <p className="m-auto py-4 text-center text-xl break-words whitespace-pre-line sm:text-2xl">
          {card.definition}
        </p>
      </section>

      <form onSubmit={check} className="grid gap-2">
        <label htmlFor={inputId} className="text-sm font-medium">
          Type the term
        </label>
        <Input
          ref={inputRef}
          id={inputId}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          readOnly={!answering}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={state.status === "incorrect" || undefined}
          className={cn(
            "h-11 text-base",
            state.status === "correct" &&
              "border-green-600 bg-green-50 focus-visible:ring-green-600/30 dark:bg-green-950",
          )}
        />
        {answering && (
          <div className="flex justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => dispatch({ type: "reveal" })}
            >
              <Eye aria-hidden /> Show
            </Button>
            <Button type="submit" disabled={typed.trim() === ""}>
              Check
            </Button>
          </div>
        )}
      </form>

      {/* The box and its live region stay mounted, so screen readers
          announce the message when it appears; the button sits outside
          the live region so it isn't read out as part of it. */}
      <div
        className={cn(
          !answering && "grid gap-3 rounded-lg border p-4 transition-colors",
          // Green for a correct answer, and for a miss once the copy matches.
          (state.status === "correct" || copyMatches) &&
            "border-green-600/40 bg-green-50 text-green-900 dark:bg-green-950 dark:text-green-100",
          missed && !copyMatches && "border-destructive/40 bg-destructive/5",
        )}
      >
        <div role="status">
          {state.status === "correct" ? (
            <p className="flex items-start gap-2 font-medium">
              <Check aria-hidden className="mt-0.5 size-4 shrink-0" />
              Correct!
            </p>
          ) : !answering ? (
            <p className="flex items-start gap-2 font-medium">
              <X aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span className="break-words">
                {state.status === "incorrect" ? "Not quite. " : ""}
                The answer is: {card.term}
              </span>
            </p>
          ) : null}
        </div>
        {state.status === "correct" && (
          <Button
            ref={continueRef}
            onClick={moveOn}
            className="justify-self-end"
          >
            {nextLabel}
          </Button>
        )}
        {missed && (
          // After a miss, the term has to be typed out before moving on.
          <form onSubmit={submitCopy} className="grid gap-2">
            <label htmlFor={copyId} className="text-sm">
              Type the answer to continue
            </label>
            <div className="flex gap-2">
              <Input
                ref={copyRef}
                id={copyId}
                value={copy}
                onChange={(event) => {
                  setCopy(event.target.value);
                  setCopyMismatch(false);
                }}
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                aria-invalid={copyMismatch || undefined}
                aria-describedby={copyMismatch ? copyErrorId : undefined}
                className={cn(
                  "h-10 bg-background text-base",
                  // Green as soon as the copy matches, before submitting.
                  copyMatches &&
                    "border-green-600 focus-visible:border-green-600 focus-visible:ring-green-600/30",
                )}
              />
              <Button type="submit" disabled={copy.trim() === ""}>
                {nextLabel}
              </Button>
            </div>
            {copyMismatch && (
              <p
                id={copyErrorId}
                role="alert"
                className="text-sm text-destructive"
              >
                That doesn&apos;t match yet. Type “{card.term}”.
              </p>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
