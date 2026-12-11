"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useId, useMemo, useReducer, useRef, useState } from "react";
import { specialLetters } from "@/lib/study/answers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  isRoundComplete,
  matchingForQuestion,
  matchingReducer,
  pairKeys,
} from "@/lib/study/matching";
import {
  type Answer,
  currentQuestion,
  isAnswered,
  startTestRun,
  testRunReducer,
} from "@/lib/study/test-run";
import { QUESTION_TYPES, type Question } from "@/lib/study/test-generator";
import { scoreTest } from "@/lib/study/test-score";
import { promptSide } from "@/lib/study/written";
import { cn } from "@/lib/utils";
import { answerInputProps } from "./answer-parts";
import { AccentKeys } from "./accent-keys";
import type { Flashcard } from "./flashcard-deck";
import { MatchingBoard, NOT_A_MATCH } from "./matching-board";
import { TestResults } from "./test-results";

/**
 * Taking a test, one question at a time (see src/lib/study/test-run.ts).
 * Nothing is marked while answering (matching questions aside, which
 * play like Matching mode); the end shows the score and a review.
 */
export function TestRunner({
  questions,
  cards,
  onExit,
}: {
  questions: Question[];
  cards: Flashcard[];
  /** Back to the settings. */
  onExit: () => void;
}) {
  const [state, dispatch] = useReducer(testRunReducer, questions, startTestRun);
  const question = currentQuestion(state);
  const keys = useMemo(() => pairKeys(cards), [cards]);

  if (!question) {
    return (
      <TestResults
        score={scoreTest(questions, state.answers, cards)}
        cards={cards}
        onRetry={() => dispatch({ type: "restart" })}
        onExit={onExit}
      />
    );
  }

  const last = state.position + 1 === questions.length;
  const answer = state.answers[state.position];
  const typeName = QUESTION_TYPES.find((t) => t.type === question.type)!.name;
  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>
          Question {state.position + 1} of {questions.length}
        </span>
        <span>{typeName}</span>
      </div>
      <div
        className="h-1 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label="Progress"
        aria-valuemin={0}
        aria-valuemax={questions.length}
        aria-valuenow={state.position}
      >
        <div
          className="h-full bg-foreground/70 transition-[width] motion-reduce:transition-none"
          style={{ width: `${(state.position / questions.length) * 100}%` }}
        />
      </div>

      {/* Keyed by position, so a new question starts with no selection. */}
      <QuestionView
        key={state.position}
        question={question}
        cards={cards}
        keys={keys}
        answer={answer}
        onAnswer={(a) => dispatch({ type: "answer", answer: a })}
        onNext={() => dispatch({ type: "next" })}
      />

      <div className="flex justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={state.position === 0}
          onClick={() => dispatch({ type: "previous" })}
        >
          <ArrowLeft aria-hidden /> Previous
        </Button>
        <Button
          type="button"
          disabled={!isAnswered(state)}
          onClick={() => dispatch({ type: "next" })}
        >
          {last ? "Finish test" : "Next"}
          {!last && <ArrowRight aria-hidden />}
        </Button>
      </div>
      {/* Tells screen readers a new question is up. */}
      <p aria-live="polite" className="sr-only">
        Question {state.position + 1} of {questions.length}
      </p>
    </div>
  );
}

function QuestionView({
  question,
  cards,
  keys,
  answer,
  onAnswer,
  onNext,
}: {
  question: Question;
  cards: Flashcard[];
  keys: number[];
  answer: Answer | null;
  onAnswer: (answer: Answer) => void;
  /** Enter in a written answer. */
  onNext: () => void;
}) {
  const name = useId();
  const box =
    "flex min-h-32 flex-col gap-1 rounded-xl border bg-card p-6 shadow-sm";
  const label =
    "text-xs font-medium tracking-wide text-muted-foreground uppercase";

  switch (question.type) {
    case "trueFalse": {
      const picked = answer?.type === "trueFalse" ? answer.value : null;
      return (
        <div className="grid grid-cols-1 gap-4">
          <section aria-label="Statement" className={box}>
            <span className={label}>Term</span>
            <p className="text-xl font-medium wrap-anywhere whitespace-pre-line sm:text-2xl">
              {cards[question.card].term}
            </p>
            <span className={cn(label, "mt-3")}>Definition</span>
            <p className="wrap-anywhere whitespace-pre-line sm:text-lg">
              {cards[question.shown].definition}
            </p>
          </section>
          <fieldset className="grid grid-cols-1 gap-2">
            <legend className="mb-2 text-sm font-medium">
              Does this definition match the term?
            </legend>
            <div className="grid grid-cols-2 gap-3">
              {([true, false] as const).map((value) => (
                <Choice
                  key={String(value)}
                  name={name}
                  checked={picked === value}
                  onSelect={() => onAnswer({ type: "trueFalse", value })}
                  className="justify-center text-center font-medium"
                >
                  {value ? "True" : "False"}
                </Choice>
              ))}
            </div>
          </fieldset>
        </div>
      );
    }
    case "multipleChoice": {
      const picked = answer?.type === "multipleChoice" ? answer.choice : null;
      return (
        <div className="grid grid-cols-1 gap-4">
          <section aria-label="Term" className={box}>
            <span className={label}>Term</span>
            <p className="text-xl font-medium wrap-anywhere whitespace-pre-line sm:text-2xl">
              {cards[question.card].term}
            </p>
          </section>
          <fieldset className="grid grid-cols-1 gap-2">
            <legend className="mb-2 text-sm font-medium">
              Choose its definition
            </legend>
            {question.options.map((option) => (
              <Choice
                key={option}
                name={name}
                checked={picked === option}
                onSelect={() =>
                  onAnswer({ type: "multipleChoice", choice: option })
                }
              >
                {cards[option].definition}
              </Choice>
            ))}
          </fieldset>
        </div>
      );
    }
    case "written":
      return (
        <WrittenQuestion
          question={question}
          cards={cards}
          answer={answer?.type === "written" ? answer.text : ""}
          onAnswer={(text) => onAnswer({ type: "written", text })}
          onNext={onNext}
        />
      );
    case "matching":
      return (
        <MatchingQuestion
          question={question}
          cards={cards}
          keys={keys}
          answer={answer?.type === "matching" ? answer : null}
          onAnswer={onAnswer}
        />
      );
  }
}

/** Type the answer for a card: the same box as Written mode, without hints. */
function WrittenQuestion({
  question,
  cards,
  answer,
  onAnswer,
  onNext,
}: {
  question: Extract<Question, { type: "written" }>;
  cards: Flashcard[];
  answer: string;
  onAnswer: (text: string) => void;
  onNext: () => void;
}) {
  const id = useId();
  const prompt = promptSide(question.answerWith);
  const inputRef = useRef<HTMLInputElement>(null);
  const letters = specialLetters(cards.map((c) => c[question.answerWith]));
  return (
    <div className="grid grid-cols-1 gap-4">
      <section
        aria-label={prompt === "term" ? "Term" : "Definition"}
        className="flex min-h-32 flex-col gap-1 rounded-xl border bg-card p-6 shadow-sm"
      >
        <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {prompt === "term" ? "Term" : "Definition"}
        </span>
        <p className="m-auto py-2 text-center text-xl wrap-anywhere whitespace-pre-line sm:text-2xl">
          {cards[question.card][prompt]}
        </p>
      </section>
      <form
        className="grid grid-cols-1 gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          onNext();
        }}
      >
        <label htmlFor={id} className="text-sm font-medium">
          Type the {question.answerWith}
        </label>
        <Input
          ref={inputRef}
          id={id}
          autoFocus
          value={answer}
          onChange={(event) => onAnswer(event.target.value)}
          {...answerInputProps}
          className="h-11 text-base"
        />
        <AccentKeys letters={letters} inputRef={inputRef} onType={onAnswer} />
      </form>
    </div>
  );
}

/**
 * Match terms to definitions with the Matching mode board and rules. The
 * question is answered once every pair is made, and the answer is the
 * wrong pairs along the way. Coming back to a finished question shows its
 * result rather than the board again.
 */
function MatchingQuestion({
  question,
  cards,
  keys,
  answer,
  onAnswer,
}: {
  question: Extract<Question, { type: "matching" }>;
  cards: Flashcard[];
  keys: number[];
  answer: Extract<Answer, { type: "matching" }> | null;
  onAnswer: (answer: Answer) => void;
}) {
  const [state, dispatch] = useReducer(matchingReducer, undefined, () =>
    matchingForQuestion(keys, question.cards, question.definitions),
  );
  // Whether it was already finished when the question came up.
  const [revisited] = useState(answer !== null);
  const complete = isRoundComplete(state);

  // Record the result once, when the last pair is made.
  const recorded = answer?.mistakes;
  useEffect(() => {
    if (complete && recorded !== state.mistakes) {
      onAnswer({ type: "matching", mistakes: state.mistakes });
    }
  }, [complete, recorded, state.mistakes, onAnswer]);

  if (revisited && answer) {
    return (
      <div className="grid grid-cols-1 gap-2 rounded-xl border bg-card p-6">
        <h2 className="font-medium">Matched</h2>
        <p role="status" className="text-sm text-muted-foreground">
          You matched all {question.cards.length} pairs
          {answer.mistakes === 0
            ? " with no mistakes"
            : ` with ${answer.mistakes} ${answer.mistakes === 1 ? "mistake" : "mistakes"}`}
          .
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3">
      <p className="text-sm font-medium">Match each term with its definition</p>
      <p
        role="status"
        className={cn(
          "min-h-5 text-sm font-medium",
          complete ? "text-green-700" : "text-destructive",
        )}
      >
        {complete ? "All pairs matched!" : state.wrong ? NOT_A_MATCH : ""}
      </p>
      <MatchingBoard state={state} cards={cards} dispatch={dispatch} />
    </div>
  );
}

/** A radio button drawn as a big button. */
function Choice({
  name,
  checked,
  onSelect,
  className,
  children,
}: {
  name: string;
  checked: boolean;
  onSelect: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label
      className={cn(
        "flex min-h-12 cursor-pointer items-center rounded-lg border bg-card p-3 wrap-anywhere whitespace-pre-line shadow-xs transition-colors",
        "hover:border-foreground/40 has-checked:border-foreground has-checked:bg-muted has-checked:ring-2 has-checked:ring-foreground/20",
        "has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
        className,
      )}
    >
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onSelect}
        className="sr-only"
      />
      {children}
    </label>
  );
}
