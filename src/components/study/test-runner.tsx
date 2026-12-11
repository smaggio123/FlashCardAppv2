"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useId, useMemo, useReducer, useRef, useState } from "react";
import { specialLetters } from "@/lib/study/answers";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  isRoundComplete,
  matchingForQuestion,
  matchingReducer,
  pairKeys,
} from "@/lib/study/matching";
import {
  type Answer,
  type TestRunState,
  currentQuestion,
  isAnswered,
  secondsRemaining,
  unansweredCount,
} from "@/lib/study/test-run";
import type { TestSessionAction } from "@/lib/study/test-session";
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
 * Any question can be jumped to, skipped or changed until the test is
 * finished. Nothing is marked while answering (matching questions aside,
 * which play like Matching mode); the end shows the score and a review.
 */
export function TestRunner({
  run,
  cards,
  dispatch,
}: {
  run: TestRunState;
  cards: Flashcard[];
  dispatch: (action: TestSessionAction) => void;
}) {
  const question = currentQuestion(run);
  const keys = useMemo(() => pairKeys(cards), [cards]);
  const [asking, setAsking] = useState<"finish" | "cancel" | null>(null);

  if (!question) {
    return (
      <TestResults
        score={scoreTest(run.questions, run.answers, cards)}
        cards={cards}
        onRetry={() => dispatch({ type: "restart", now: Date.now() })}
        onExit={() => dispatch({ type: "exit" })}
      />
    );
  }

  const total = run.questions.length;
  const last = run.position + 1 === total;
  const answer = run.answers[run.position];
  const unanswered = unansweredCount(run);
  const typeName = QUESTION_TYPES.find((t) => t.type === question.type)!.name;
  function finish() {
    if (unanswered > 0) setAsking("finish");
    else dispatch({ type: "finish" });
  }
  const next = () => (last ? finish() : dispatch({ type: "next" }));

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setAsking("cancel")}
        >
          Cancel test
        </Button>
        {run.deadline !== null && <TimeLeft run={run} />}
      </div>

      <nav
        aria-label="Questions"
        className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto p-1"
      >
        {run.questions.map((_, i) => {
          const done = isAnswered(run, i);
          return (
            <button
              key={i}
              type="button"
              aria-label={`Question ${i + 1}, ${done ? "answered" : "not answered"}`}
              aria-current={i === run.position ? "step" : undefined}
              onClick={() => dispatch({ type: "goTo", position: i })}
              className={cn(
                "flex size-8 cursor-pointer items-center justify-center rounded-md border text-sm tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                done
                  ? "border-foreground bg-foreground text-background"
                  : "bg-card text-muted-foreground hover:border-foreground/40",
                i === run.position &&
                  "ring-2 ring-foreground/50 ring-offset-1 ring-offset-background",
              )}
            >
              {i + 1}
            </button>
          );
        })}
      </nav>

      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>
          Question {run.position + 1} of {total}
        </span>
        <span>{typeName}</span>
      </div>
      {/* Keyed by position, so a new question starts with no selection. */}
      <QuestionView
        key={run.position}
        question={question}
        cards={cards}
        keys={keys}
        answer={answer}
        onAnswer={(a) => dispatch({ type: "answer", answer: a })}
        onNext={next}
      />

      <div className="flex justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={run.position === 0}
          onClick={() => dispatch({ type: "previous" })}
        >
          <ArrowLeft aria-hidden /> Previous
        </Button>
        <Button type="button" onClick={next}>
          {last ? "Finish test" : "Next"}
          {!last && <ArrowRight aria-hidden />}
        </Button>
      </div>
      {/* Tells screen readers a new question is up. */}
      <p aria-live="polite" className="sr-only">
        Question {run.position + 1} of {total}
      </p>

      <Dialog
        open={asking !== null}
        onOpenChange={(open) => !open && setAsking(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {asking === "cancel" ? "Cancel this test?" : "Finish the test?"}
            </DialogTitle>
            <DialogDescription>
              {asking === "cancel"
                ? "Your answers will be lost, and you'll go back to the settings."
                : `${unanswered} ${unanswered === 1 ? "question isn't" : "questions aren't"} answered. Unanswered questions score nothing.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              Keep going
            </DialogClose>
            <Button
              variant={asking === "cancel" ? "destructive" : "default"}
              onClick={() => {
                setAsking(null);
                dispatch({ type: asking === "cancel" ? "exit" : "finish" });
              }}
            >
              {asking === "cancel" ? "Cancel test" : "Finish anyway"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** The time remaining, as minutes and seconds. */
function TimeLeft({ run }: { run: TestRunState }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(interval);
  }, []);
  const seconds = secondsRemaining(run, now) ?? 0;
  const text = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <p className="text-sm">
      Time left{" "}
      <span
        role="timer"
        className={cn(
          "font-mono text-lg tabular-nums",
          seconds <= 30 && "text-destructive",
        )}
      >
        {text}
      </span>
    </p>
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
  const [state, dispatch] = useReducer(matchingReducer, undefined, () => {
    const fresh = matchingForQuestion(
      keys,
      question.cards,
      question.definitions,
    );
    // Pick up where it was left.
    return answer
      ? {
          ...fresh,
          matchedTerms: answer.terms,
          matchedDefinitions: answer.definitions,
          mistakes: answer.mistakes,
        }
      : fresh;
  });
  // Whether it was already finished when the question came up.
  const [revisited] = useState(
    answer !== null && answer.terms.length === question.cards.length,
  );
  const complete = isRoundComplete(state);

  // Record progress as pairs are made or missed.
  const changed =
    state.matchedTerms.length !== (answer?.terms.length ?? 0) ||
    state.mistakes !== (answer?.mistakes ?? 0);
  useEffect(() => {
    if (!changed) return;
    onAnswer({
      type: "matching",
      terms: state.matchedTerms,
      definitions: state.matchedDefinitions,
      mistakes: state.mistakes,
    });
  }, [
    changed,
    state.matchedTerms,
    state.matchedDefinitions,
    state.mistakes,
    onAnswer,
  ]);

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
          complete ? "text-green-700 dark:text-green-400" : "text-destructive",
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
