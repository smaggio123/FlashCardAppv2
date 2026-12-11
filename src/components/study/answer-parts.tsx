"use client";

import { Check, RotateCcw, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type AnswerChecks, isCorrectAnswer } from "@/lib/study/answers";
import {
  type LearnState,
  type LearnStatus,
  correctCount,
} from "@/lib/study/learn";
import type { AnswerSide } from "@/lib/study/written";
import { cn } from "@/lib/utils";
import { AccentKeys } from "./accent-keys";
import type { Flashcard } from "./flashcard-deck";

/**
 * Pieces shared by the modes where the user types answers (Learn and
 * Written): the progress line, the feedback box with copy-to-continue,
 * and the results screen.
 */

/** Turns off the browser's typing help, which would give answers away. */
export const answerInputProps = {
  autoComplete: "off",
  autoCapitalize: "off",
  autoCorrect: "off",
  spellCheck: false,
} as const;

export const SIDE_NAMES: Record<AnswerSide, string> = {
  term: "Term",
  definition: "Definition",
};

/** The "Answer with: Term / Definition" switch. */
export function AnswerWithPicker({
  value,
  onPick,
}: {
  value: AnswerSide;
  /** The other side was picked; the value only changes if the caller does. */
  onPick: (side: AnswerSide) => void;
}) {
  const name = useId();
  return (
    <fieldset className="flex flex-wrap items-center gap-2 text-sm">
      <legend className="sr-only">Answer with</legend>
      <span aria-hidden className="text-muted-foreground">
        Answer with
      </span>
      <div className="inline-flex rounded-lg border p-0.5">
        {(["term", "definition"] as const).map((side) => (
          <label
            key={side}
            className="cursor-pointer rounded-md px-3 py-1 font-medium text-muted-foreground transition-colors has-checked:bg-foreground has-checked:text-background has-focus-visible:ring-2 has-focus-visible:ring-ring/50"
          >
            <input
              type="radio"
              name={name}
              value={side}
              checked={value === side}
              onChange={() => onPick(side)}
              className="sr-only"
            />
            {SIDE_NAMES[side]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function RoundProgress({ state }: { state: LearnState }) {
  const roundSize = state.round.length;
  const isPractice = roundSize < state.total;
  return (
    <>
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>
          {isPractice ? "Practice: " : ""}Card {state.position + 1} of{" "}
          {roundSize}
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
    </>
  );
}

/** "See results" on the round's last card, "Continue" before that. */
export function nextLabel(state: LearnState) {
  return state.position + 1 === state.round.length ? "See results" : "Continue";
}

/**
 * The box under the answer: "Correct!" and Continue, or after a miss the
 * right answer and a box to type it out; only a match moves on. Green for
 * a correct answer and for a matching copy, red for a miss until then.
 *
 * It stays mounted, so screen readers announce the message when it
 * appears; the buttons sit outside the live region so they aren't read
 * out as part of it. Continue and the copy box take focus as they appear.
 */
export function AnswerFeedback({
  status,
  answer,
  checks,
  letters,
  nextLabel,
  onContinue,
  onOverride,
}: {
  status: LearnStatus;
  /** The right answer for the current card. */
  answer: string;
  /** What the current card asks of a typed answer. */
  checks: AnswerChecks;
  letters: string[];
  nextLabel: string;
  /** After Continue, or a copy that matches. */
  onContinue: () => void;
  /** Offers "I was right" after a typed answer was marked wrong. */
  onOverride?: () => void;
}) {
  const [copy, setCopy] = useState("");
  const [copyMismatch, setCopyMismatch] = useState(false);
  const copyId = useId();
  const copyErrorId = useId();
  const copyRef = useRef<HTMLInputElement>(null);

  const answering = status === "answering";
  const missed = status === "incorrect" || status === "revealed";
  const copyMatches = missed && isCorrectAnswer(copy, answer, checks);

  function submitCopy(event: React.FormEvent) {
    event.preventDefault();
    if (copy.trim() === "") return;
    const matches = isCorrectAnswer(copy, answer, checks);
    setCopyMismatch(!matches);
    if (matches) {
      setCopy("");
      onContinue();
    }
  }

  return (
    <div
      className={cn(
        !answering && "grid gap-3 rounded-lg border p-4 transition-colors",
        // Green for a correct answer, and for a miss once the copy matches.
        (status === "correct" || copyMatches) &&
          "border-green-600/40 bg-green-50 text-green-900 dark:bg-green-950 dark:text-green-100",
        missed && !copyMatches && "border-destructive/40 bg-destructive/5",
      )}
    >
      <div role="status">
        {status === "correct" ? (
          <p className="flex items-start gap-2 font-medium">
            <Check aria-hidden className="mt-0.5 size-4 shrink-0" />
            Correct!
          </p>
        ) : missed ? (
          <p className="flex items-start gap-2 font-medium">
            <X aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span className="wrap-anywhere whitespace-pre-line">
              {status === "incorrect" ? "Not quite. " : ""}
              The answer is: {answer}
            </span>
          </p>
        ) : null}
      </div>
      {status === "correct" && (
        <Button autoFocus onClick={onContinue} className="justify-self-end">
          {nextLabel}
        </Button>
      )}
      {missed && (
        <form onSubmit={submitCopy} className="grid grid-cols-1 gap-2">
          <label htmlFor={copyId} className="text-sm">
            Type the answer to continue
          </label>
          <div className="flex gap-2">
            <Input
              autoFocus
              ref={copyRef}
              id={copyId}
              value={copy}
              onChange={(event) => {
                setCopy(event.target.value);
                setCopyMismatch(false);
              }}
              {...answerInputProps}
              aria-invalid={copyMismatch || undefined}
              aria-describedby={copyMismatch ? copyErrorId : undefined}
              className={cn(
                // The field itself stays white; only its border turns green.
                "h-10 bg-background text-base",
                copyMatches &&
                  "border-green-600 focus-visible:border-green-600 focus-visible:ring-green-600/30",
              )}
            />
            <Button type="submit" disabled={copy.trim() === ""}>
              {nextLabel}
            </Button>
          </div>
          <AccentKeys
            letters={letters}
            inputRef={copyRef}
            onType={(text) => {
              setCopy(text);
              setCopyMismatch(false);
            }}
          />
          {status === "incorrect" && onOverride && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="justify-self-start"
              onClick={() => {
                setCopy("");
                setCopyMismatch(false);
                onOverride();
              }}
            >
              I was right
            </Button>
          )}
          {copyMismatch && (
            <p
              id={copyErrorId}
              role="alert"
              className="text-sm text-destructive"
            >
              That doesn&apos;t match yet. Type “{answer}”.
            </p>
          )}
        </form>
      )}
    </div>
  );
}

/** The score, the missed cards, and buttons to practise them or restart. */
export function RoundResults({
  state,
  cards,
  onPracticeMissed,
  onRestart,
}: {
  state: LearnState;
  cards: Flashcard[];
  onPracticeMissed: () => void;
  onRestart: () => void;
}) {
  const roundSize = state.round.length;
  const isPractice = roundSize < state.total;
  return (
    <div className="grid grid-cols-1 gap-4 rounded-xl border bg-card p-6">
      <h2 className="text-xl font-semibold">
        {isPractice ? "Practice round done" : "Round done"}
      </h2>
      <p role="status">
        You got {correctCount(state)} of {roundSize} right.
      </p>
      {state.missed.length > 0 && (
        <div className="grid grid-cols-1 gap-2">
          <h3 className="text-sm font-medium text-muted-foreground">Missed</h3>
          <ul
            aria-label="Missed terms"
            className="grid grid-cols-1 gap-1 text-sm"
          >
            {state.missed.map((i) => (
              <li
                key={cards[i].id}
                className="grid grid-cols-1 gap-1 rounded-md bg-muted px-3 py-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-4"
              >
                <span className="font-medium wrap-anywhere">
                  {cards[i].term}
                </span>
                <span className="wrap-anywhere whitespace-pre-line text-muted-foreground">
                  {cards[i].definition}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {state.missed.length > 0 && (
          <Button autoFocus onClick={onPracticeMissed}>
            Practice missed ({state.missed.length})
          </Button>
        )}
        <Button
          variant="outline"
          autoFocus={state.missed.length === 0}
          onClick={onRestart}
        >
          <RotateCcw aria-hidden /> Start over
        </Button>
      </div>
    </div>
  );
}
