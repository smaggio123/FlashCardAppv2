"use client";

import { useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  MAX_PER_TYPE,
  QUESTION_TYPES,
  type Question,
  type QuestionType,
  availableTypes,
  defaultMix,
  generateTest,
  mixTotal,
} from "@/lib/study/test-generator";
import type { Flashcard } from "./flashcard-deck";

/**
 * Test mode, step one: choose how many questions of each type, then
 * generate the test (see src/lib/study/test-generator.ts). Answering,
 * grading and results arrive in plan steps 6.2 to 6.4; until then the
 * generated questions are shown as a preview.
 */
export function TestSetup({ cards }: { cards: Flashcard[] }) {
  const available = useMemo(() => availableTypes(cards), [cards]);
  const [counts, setCounts] = useState<Record<QuestionType, string>>(() => {
    const mix = defaultMix(cards);
    return {
      trueFalse: String(mix.trueFalse),
      multipleChoice: String(mix.multipleChoice),
      matching: String(mix.matching),
      written: String(mix.written),
    };
  });
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const id = useId();

  // Whole numbers from 0 to the limit; anything else is flagged.
  const parsed = Object.fromEntries(
    QUESTION_TYPES.map(({ type }) => {
      const text = counts[type].trim();
      const value = Number(text);
      const valid =
        text !== "" &&
        Number.isInteger(value) &&
        value >= 0 &&
        value <= MAX_PER_TYPE;
      return [type, valid ? value : null];
    }),
  ) as Record<QuestionType, number | null>;
  const invalid = QUESTION_TYPES.some(({ type }) => parsed[type] === null);
  const total = invalid ? 0 : mixTotal(parsed as Record<QuestionType, number>);

  function generate(event: React.FormEvent) {
    event.preventDefault();
    if (invalid || total === 0) return;
    setQuestions(
      generateTest(cards, parsed as Record<QuestionType, number>, Math.random),
    );
  }

  return (
    <div className="grid gap-6">
      <form
        onSubmit={generate}
        className="grid gap-4 rounded-xl border bg-card p-4"
      >
        <fieldset className="grid gap-3">
          <legend className="text-sm font-medium">
            Questions of each type
          </legend>
          {QUESTION_TYPES.map(({ type, name, description }) => {
            const enabled = available[type];
            const fieldId = `${id}-${type}`;
            const bad = enabled && parsed[type] === null;
            return (
              <div
                key={type}
                className="grid grid-cols-[1fr_5rem] items-center gap-x-4 gap-y-1"
              >
                <label htmlFor={fieldId} className="grid gap-0.5 text-sm">
                  <span className="font-medium">{name}</span>
                  <span className="text-muted-foreground">
                    {enabled
                      ? description
                      : "Needs at least two different definitions."}
                  </span>
                </label>
                <Input
                  id={fieldId}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={MAX_PER_TYPE}
                  step={1}
                  disabled={!enabled}
                  value={enabled ? counts[type] : "0"}
                  aria-invalid={bad || undefined}
                  onChange={(event) =>
                    setCounts({ ...counts, [type]: event.target.value })
                  }
                  className="h-10 text-center"
                />
              </div>
            );
          })}
        </fieldset>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p
            role="status"
            className={invalid ? "text-sm text-destructive" : "text-sm"}
          >
            {invalid
              ? `Use whole numbers from 0 to ${MAX_PER_TYPE}.`
              : total === 0
                ? "Choose at least one question."
                : `${total} ${total === 1 ? "question" : "questions"} in all`}
          </p>
          <Button type="submit" disabled={invalid || total === 0}>
            {questions ? "Generate again" : "Generate test"}
          </Button>
        </div>
      </form>

      {questions && (
        <section aria-label="Generated test" className="grid gap-3">
          <div>
            <h2 className="text-lg font-semibold">Preview</h2>
            <p className="text-sm text-muted-foreground">
              Taking the test comes in a later step; this shows what was
              generated.
            </p>
          </div>
          <ol className="grid gap-2">
            {questions.map((question, index) => (
              <li
                key={index}
                className="grid gap-1 rounded-lg border bg-card p-3 text-sm"
              >
                <QuestionPreview question={question} cards={cards} />
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

function QuestionPreview({
  question,
  cards,
}: {
  question: Question;
  cards: Flashcard[];
}) {
  const name = QUESTION_TYPES.find((t) => t.type === question.type)!.name;
  const label = (
    <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
      {name}
    </span>
  );
  switch (question.type) {
    case "trueFalse":
      return (
        <>
          {label}
          <span className="break-words">
            <b>{cards[question.card].term}</b> means “
            {cards[question.shown].definition}”
          </span>
        </>
      );
    case "multipleChoice":
      return (
        <>
          {label}
          <b className="break-words">{cards[question.card].term}</b>
          <ul className="grid list-disc gap-0.5 pl-5 text-muted-foreground">
            {question.options.map((option) => (
              <li key={option} className="break-words">
                {cards[option].definition}
              </li>
            ))}
          </ul>
        </>
      );
    case "matching":
      return (
        <>
          {label}
          <span className="break-words">
            Match {question.cards.length} terms:{" "}
            {question.cards.map((c) => cards[c].term).join(", ")}
          </span>
        </>
      );
    case "written":
      return (
        <>
          {label}
          <span className="break-words">
            Type the {question.answerWith} for “
            {
              cards[question.card][
                question.answerWith === "term" ? "definition" : "term"
              ]
            }
            ”
          </span>
        </>
      );
  }
}
