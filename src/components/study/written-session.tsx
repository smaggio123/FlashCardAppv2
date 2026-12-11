"use client";

import { Lightbulb } from "lucide-react";
import { useEffect, useId, useReducer, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isCorrectAnswer, specialLetters } from "@/lib/study/answers";
import { currentCard } from "@/lib/study/learn";
import {
  type AnswerSide,
  hintText,
  maxHints,
  promptSide,
  startWritten,
  writtenReducer,
} from "@/lib/study/written";
import { cn } from "@/lib/utils";
import {
  AnswerFeedback,
  RoundProgress,
  RoundResults,
  answerInputProps,
  nextLabel,
} from "./answer-parts";
import { AccentKeys } from "./accent-keys";
import type { Flashcard } from "./flashcard-deck";

const SIDE_NAMES: Record<AnswerSide, string> = {
  term: "Term",
  definition: "Definition",
};

/**
 * Written mode: pick whether to answer with the term or the definition,
 * then type it for each card. Hint shows the answer a letter at a time.
 * After a miss, the right answer has to be typed out before moving on.
 * Switching sides starts a new round.
 */
export function WrittenSession({ cards }: { cards: Flashcard[] }) {
  const [side, setSide] = useState<AnswerSide>("term");
  const name = useId();
  return (
    <div className="grid grid-cols-1 gap-4">
      <fieldset className="flex flex-wrap items-center gap-2 text-sm">
        <legend className="sr-only">Answer with</legend>
        <span aria-hidden className="text-muted-foreground">
          Answer with
        </span>
        <div className="inline-flex rounded-lg border p-0.5">
          {(["term", "definition"] as const).map((value) => (
            <label
              key={value}
              className="cursor-pointer rounded-md px-3 py-1 font-medium text-muted-foreground transition-colors has-checked:bg-foreground has-checked:text-background has-focus-visible:ring-2 has-focus-visible:ring-ring/50"
            >
              <input
                type="radio"
                name={name}
                value={value}
                checked={side === value}
                onChange={() => setSide(value)}
                className="sr-only"
              />
              {SIDE_NAMES[value]}
            </label>
          ))}
        </div>
      </fieldset>
      <WrittenRound key={side} cards={cards} side={side} />
    </div>
  );
}

function WrittenRound({
  cards,
  side,
}: {
  cards: Flashcard[];
  side: AnswerSide;
}) {
  const [state, dispatch] = useReducer(
    writtenReducer,
    cards.length,
    startWritten,
  );
  const [typed, setTyped] = useState("");
  const inputId = useId();
  const hintId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const index = currentCard(state);
  const card = index === undefined ? undefined : cards[index];
  const answering = state.status === "answering";

  // As in Learn: the answer box has focus while answering; the feedback
  // box focuses its own Continue button or copy box.
  useEffect(() => {
    if (answering) inputRef.current?.focus();
  }, [state, answering]);

  if (!card) {
    return (
      <RoundResults
        state={state}
        cards={cards}
        onPracticeMissed={() => dispatch({ type: "practiceMissed" })}
        onRestart={() => dispatch({ type: "restart" })}
      />
    );
  }

  const answer = card[side];
  const prompt = promptSide(side);
  const hintLimit = maxHints(answer);
  const checks = card;
  const letters = specialLetters(cards.map((c) => c[side]));

  function check(event: React.FormEvent) {
    event.preventDefault();
    if (!answering || typed.trim() === "") return;
    const correct = isCorrectAnswer(typed, answer, checks);
    dispatch({ type: "check", correct });
  }

  return (
    <div className="grid grid-cols-1 gap-4">
      <RoundProgress state={state} />

      <section
        aria-label={SIDE_NAMES[prompt]}
        className="flex min-h-40 flex-col rounded-xl border bg-card p-6 shadow-sm"
      >
        <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {SIDE_NAMES[prompt]}
        </span>
        <p className="m-auto py-4 text-center text-xl wrap-anywhere whitespace-pre-line sm:text-2xl">
          {card[prompt]}
        </p>
      </section>

      <form onSubmit={check} className="grid grid-cols-1 gap-2">
        <label htmlFor={inputId} className="text-sm font-medium">
          Type the {side}
        </label>
        <Input
          ref={inputRef}
          id={inputId}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          readOnly={!answering}
          {...answerInputProps}
          aria-invalid={state.status === "incorrect" || undefined}
          aria-describedby={state.hints > 0 ? hintId : undefined}
          className={cn(
            "h-11 text-base",
            state.status === "correct" &&
              "border-green-600 bg-green-50 focus-visible:ring-green-600/30 dark:bg-green-950",
          )}
        />
        {/* Live, so each new letter is read out. */}
        <p
          id={hintId}
          aria-live="polite"
          className="min-h-5 text-sm text-muted-foreground"
        >
          {state.hints > 0 && answering && (
            <>
              Hint:{" "}
              <span className="font-mono tracking-widest break-all text-foreground">
                {hintText(answer, state.hints)}
              </span>
            </>
          )}
        </p>
        {answering && (
          <AccentKeys letters={letters} inputRef={inputRef} onType={setTyped} />
        )}
        {answering && (
          <div className="flex justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={state.hints >= hintLimit}
              onClick={() => {
                dispatch({ type: "hint", max: hintLimit });
                inputRef.current?.focus();
              }}
            >
              <Lightbulb aria-hidden /> Hint
            </Button>
            <Button type="submit" disabled={typed.trim() === ""}>
              Check
            </Button>
          </div>
        )}
      </form>

      <AnswerFeedback
        status={state.status}
        answer={answer}
        checks={checks}
        letters={letters}
        nextLabel={nextLabel(state)}
        onContinue={() => {
          setTyped("");
          dispatch(
            state.status === "correct"
              ? { type: "continue" }
              : { type: "copy", matches: true },
          );
        }}
      />
    </div>
  );
}
