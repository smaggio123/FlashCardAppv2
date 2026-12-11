"use client";

import { Eye, Shuffle } from "lucide-react";
import { useEffect, useId, useReducer, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isCorrectAnswer, specialLetters } from "@/lib/study/answers";
import { roundOrder } from "@/lib/study/flashcards";
import {
  type LearnSessionAction,
  atRoundStart,
  currentCard,
  learnSessionReducer,
  startLearnSession,
} from "@/lib/study/learn";
import { type AnswerSide, promptSide } from "@/lib/study/written";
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
import type { Flashcard } from "./flashcard-deck";
import { StartOverDialog } from "./start-over-dialog";

/**
 * Learn mode: shows one side of a card, the user types the other (the
 * definition unless switched). Check compares it (see lib/study/answers);
 * Show gives up and reveals it. After a miss, the user types the answer
 * out, or says they were right. After the last card: the score, and a round
 * of just the missed cards.
 */
export function LearnSession({ cards }: { cards: Flashcard[] }) {
  const [state, dispatch] = useReducer(
    learnSessionReducer,
    cards.length,
    startLearnSession,
  );
  const [typed, setTyped] = useState("");
  const [switchTo, setSwitchTo] = useState<AnswerSide | null>(null);
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const index = currentCard(state);
  const card = index === undefined ? undefined : cards[index];
  const answering = state.status === "answering";
  const { answerWith, shuffled } = state;
  const prompt = promptSide(answerWith);
  const letters = specialLetters(cards.map((c) => c[answerWith]));
  const everyCard = cards.map((_, i) => i);

  function swapSides(side: AnswerSide) {
    setTyped("");
    dispatch({
      type: "setAnswerWith",
      answerWith: side,
      order: roundOrder(everyCard, shuffled),
    });
  }
  /** A new round of these cards, shuffled if that's on. */
  function startRound(round: number[]) {
    dispatch({ type: "start", order: roundOrder(round, shuffled) });
  }
  function next(action: LearnSessionAction) {
    setTyped("");
    dispatch(action);
  }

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
      correct: isCorrectAnswer(typed, card[answerWith], card),
    });
  }

  const settings = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <AnswerWithPicker
        value={answerWith}
        onPick={(side) => {
          // Free before any progress; otherwise ask first.
          if (atRoundStart(state)) swapSides(side);
          else setSwitchTo(side);
        }}
      />
      <Button
        variant={shuffled ? "default" : "outline"}
        size="sm"
        aria-pressed={shuffled}
        title="Starts the round again"
        onClick={() => {
          setTyped("");
          dispatch({
            type: "setShuffled",
            shuffled: !shuffled,
            order: roundOrder(everyCard, !shuffled),
          });
        }}
      >
        <Shuffle aria-hidden /> Shuffle
      </Button>
      <StartOverDialog
        open={switchTo !== null}
        onOpenChange={(open) => !open && setSwitchTo(null)}
        switchingTo={switchTo ?? answerWith}
        onConfirm={() => switchTo && swapSides(switchTo)}
      />
    </div>
  );

  if (!card) {
    return (
      <div className="grid grid-cols-1 gap-4">
        {settings}
        <RoundResults
          state={state}
          cards={cards}
          onPracticeMissed={() => startRound(state.missed)}
          onRestart={() => startRound(everyCard)}
        />
      </div>
    );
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
          Type the {answerWith}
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

      {/* Keyed so that a copy typed for one card never carries over. */}
      <AnswerFeedback
        key={`${index}-${state.position}`}
        status={state.status}
        answer={card[answerWith]}
        checks={card}
        letters={letters}
        nextLabel={nextLabel(state)}
        onContinue={() =>
          next(
            state.status === "correct"
              ? { type: "continue" }
              : { type: "copy", matches: true },
          )
        }
        onOverride={() => next({ type: "override" })}
      />
    </div>
  );
}
