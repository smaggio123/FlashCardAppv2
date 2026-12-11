"use client";

import { Eye } from "lucide-react";
import { useEffect, useId, useReducer, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isCorrectAnswer, specialLetters } from "@/lib/study/answers";
import { currentCard, learnReducer, startLearn } from "@/lib/study/learn";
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

/**
 * Learn mode: shows a definition, the user types the term. Check compares
 * it (see lib/study/answers); Show gives up and reveals it. After
 * a miss, the user types the term out, and only a match moves on. After
 * the last card: the score, and a round of just the missed cards.
 */
export function LearnSession({ cards }: { cards: Flashcard[] }) {
  const [state, dispatch] = useReducer(learnReducer, cards.length, startLearn);
  const [typed, setTyped] = useState("");
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const index = currentCard(state);
  const card = index === undefined ? undefined : cards[index];
  const answering = state.status === "answering";
  const letters = specialLetters(cards.map((c) => c.term));

  // Keyboard flow: type, Enter to check, then Enter to continue (or, after
  // a miss, type the answer out and Enter). The feedback box focuses its
  // own Continue button or copy box.
  useEffect(() => {
    if (answering) inputRef.current?.focus();
  }, [state, answering]);

  function check(event: React.FormEvent) {
    event.preventDefault();
    if (!card || !answering || typed.trim() === "") return;
    dispatch({
      type: "check",
      correct: isCorrectAnswer(typed, card.term, card),
    });
  }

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

  return (
    <div className="grid grid-cols-1 gap-4">
      <RoundProgress state={state} />

      <section
        aria-label="Definition"
        className="flex min-h-40 flex-col rounded-xl border bg-card p-6 shadow-sm"
      >
        <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Definition
        </span>
        <p className="m-auto py-4 text-center text-xl wrap-anywhere whitespace-pre-line sm:text-2xl">
          {card.definition}
        </p>
      </section>

      <form onSubmit={check} className="grid grid-cols-1 gap-2">
        <label htmlFor={inputId} className="text-sm font-medium">
          Type the term
        </label>
        <Input
          ref={inputRef}
          id={inputId}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          readOnly={!answering}
          {...answerInputProps}
          aria-invalid={state.status === "incorrect" || undefined}
          className={cn(
            "h-11 text-base",
            state.status === "correct" &&
              "border-green-600 bg-green-50 focus-visible:ring-green-600/30 dark:bg-green-950",
          )}
        />
        {answering && (
          <AccentKeys letters={letters} inputRef={inputRef} onType={setTyped} />
        )}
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

      <AnswerFeedback
        status={state.status}
        answer={card.term}
        checks={card}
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
