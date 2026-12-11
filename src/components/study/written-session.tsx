"use client";

import { Lightbulb } from "lucide-react";
import { useEffect, useId, useReducer, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isCorrectAnswer, specialLetters } from "@/lib/study/answers";
import { atRoundStart, currentCard } from "@/lib/study/learn";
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
  AnswerWithPicker,
  SIDE_NAMES,
  RoundProgress,
  RoundResults,
  answerInputProps,
  nextLabel,
} from "./answer-parts";
import { AccentKeys } from "./accent-keys";
import { StartOverDialog } from "./start-over-dialog";
import type { Flashcard } from "./flashcard-deck";

/**
 * Written mode: pick whether to answer with the term or the definition,
 * then type it for each card. Hint shows a bit more of the answer each time.
 * After a miss, the right answer has to be typed out before moving on.
 * Switching sides starts a new round.
 */
export function WrittenSession({ cards }: { cards: Flashcard[] }) {
  const [side, setSide] = useState<AnswerSide>("definition");
  return <WrittenRound key={side} cards={cards} side={side} onSide={setSide} />;
}

function WrittenRound({
  cards,
  side,
  onSide,
}: {
  cards: Flashcard[];
  side: AnswerSide;
  onSide: (side: AnswerSide) => void;
}) {
  const [state, dispatch] = useReducer(
    writtenReducer,
    cards.length,
    startWritten,
  );
  const [switchTo, setSwitchTo] = useState<AnswerSide | null>(null);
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

  const settings = (
    <>
      <AnswerWithPicker
        value={side}
        onPick={(picked) => {
          // Free before any progress; otherwise ask first.
          if (atRoundStart(state)) onSide(picked);
          else setSwitchTo(picked);
        }}
      />
      <StartOverDialog
        open={switchTo !== null}
        onOpenChange={(open) => !open && setSwitchTo(null)}
        switchingTo={switchTo ?? side}
        onConfirm={() => switchTo && onSide(switchTo)}
      />
    </>
  );

  if (!card) {
    return (
      <div className="grid grid-cols-1 gap-4">
        {settings}
        <RoundResults
          state={state}
          cards={cards}
          onPracticeMissed={() => dispatch({ type: "practiceMissed" })}
          onRestart={() => dispatch({ type: "restart" })}
        />
      </div>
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
      {settings}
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
        {/* Live, so each new hint is read out. */}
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
