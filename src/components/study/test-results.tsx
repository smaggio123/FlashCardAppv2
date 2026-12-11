import { ArrowLeft, Check, RotateCcw, Target, X } from "lucide-react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { QUESTION_TYPES } from "@/lib/study/test-generator";
import {
  type QuestionResult,
  type TestScore,
  isRightLink,
  missedCards,
} from "@/lib/study/test-score";
import { cn } from "@/lib/utils";
import type { Flashcard } from "./flashcard-deck";

/**
 * The end of a test: the score, then every question with what was
 * answered and what was right (scoring is in src/lib/study/test-score.ts).
 */
export function TestResults({
  score,
  cards,
  setId,
  onRetry,
  onExit,
}: {
  score: TestScore;
  cards: Flashcard[];
  setId: string;
  /** The same questions again. */
  onRetry: () => void;
  /** Back to the settings, for a new test. */
  onExit: () => void;
}) {
  const { points, maxPoints, percent } = score;
  const missed = missedCards(score.results, cards).map((i) => cards[i].id);
  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="grid grid-cols-1 gap-4 rounded-xl border bg-card p-6">
        <h2 className="text-xl font-semibold">Test finished</h2>
        <p className="text-4xl font-semibold tabular-nums">{percent}%</p>
        <p role="status">
          You got {points} of {maxPoints} {maxPoints === 1 ? "point" : "points"}
          .
        </p>
        <div className="flex flex-wrap gap-2">
          <Button autoFocus onClick={onRetry}>
            <RotateCcw aria-hidden /> Try again
          </Button>
          <Button variant="outline" onClick={onExit}>
            <ArrowLeft aria-hidden /> Back to settings
          </Button>
          {missed.length > 0 && (
            <Link
              href={`/sets/${setId}/study/copy-area?focus=${missed.join(",")}`}
              className={buttonVariants({ variant: "outline" })}
            >
              <Target aria-hidden /> Focus on incorrect
            </Link>
          )}
        </div>
      </div>

      <section
        aria-labelledby="review-heading"
        className="grid grid-cols-1 gap-3"
      >
        <h2 id="review-heading" className="text-lg font-semibold">
          Review
        </h2>
        <ol className="grid grid-cols-1 gap-3">
          {score.results.map((result, i) => (
            <li key={i}>
              <ReviewItem number={i + 1} result={result} cards={cards} />
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function ReviewItem({
  number,
  result,
  cards,
}: {
  number: number;
  result: QuestionResult;
  cards: Flashcard[];
}) {
  const { question, answer, correct, points, maxPoints } = result;
  const typeName = QUESTION_TYPES.find((t) => t.type === question.type)!.name;
  const lines: { label: string; text: string }[] = [];

  switch (question.type) {
    case "trueFalse":
      lines.push(
        { label: "Term", text: cards[question.card].term },
        { label: "Shown definition", text: cards[question.shown].definition },
        {
          label: "Your answer",
          text:
            answer?.type === "trueFalse"
              ? answer.value
                ? "True"
                : "False"
              : "No answer",
        },
      );
      if (!correct) {
        lines.push({
          label: "Correct answer",
          text: question.isTrue
            ? "True"
            : `False (it means “${cards[question.card].definition}”)`,
        });
      }
      break;
    case "multipleChoice":
      lines.push(
        { label: "Term", text: cards[question.card].term },
        {
          label: "Your answer",
          text:
            answer?.type === "multipleChoice"
              ? cards[answer.choice].definition
              : "No answer",
        },
      );
      if (!correct) {
        lines.push({
          label: "Correct answer",
          text: cards[question.card].definition,
        });
      }
      break;
    case "written": {
      const prompt = question.answerWith === "term" ? "definition" : "term";
      lines.push(
        {
          label: prompt === "term" ? "Term" : "Definition",
          text: cards[question.card][prompt],
        },
        {
          label: "Your answer",
          text:
            answer?.type === "written" && answer.text.trim() !== ""
              ? answer.text
              : "No answer",
        },
      );
      if (!correct) {
        lines.push({
          label: "Correct answer",
          text: cards[question.card][question.answerWith],
        });
      }
      break;
    }
    case "matching": {
      const links = answer?.type === "matching" ? answer.links : [];
      lines.push({
        label: "Result",
        text: `${points} of ${maxPoints} pairs right`,
      });
      question.cards.forEach((card, i) => {
        const link = links.find(([term]) => term === card);
        const right = link && isRightLink(link, question, cards);
        const chosen = link ? cards[link[1]].definition : "not linked";
        lines.push({
          label: `Pair ${i + 1}`,
          text: right
            ? `${cards[card].term} = ${chosen}`
            : `${cards[card].term}: you chose ${link ? `“${chosen}”` : "nothing"}. Correct: ${cards[card].definition}`,
        });
      });
      break;
    }
  }

  return (
    <article
      aria-label={`Question ${number}: ${correct ? "correct" : "incorrect"}`}
      className={cn(
        "grid gap-2 rounded-xl border bg-card p-4",
        correct ? "border-green-600/40" : "border-destructive/40",
      )}
    >
      <header className="flex items-center justify-between gap-2 text-sm">
        <span className="font-medium">
          Question {number}{" "}
          <span className="font-normal text-muted-foreground">
            · {typeName}
          </span>
        </span>
        <span
          className={cn(
            "inline-flex items-center gap-1 font-medium",
            correct ? "text-green-700 dark:text-green-400" : "text-destructive",
          )}
        >
          {correct ? (
            <Check className="size-4" aria-hidden />
          ) : (
            <X className="size-4" aria-hidden />
          )}
          {correct
            ? "Correct"
            : points > 0
              ? `${points} of ${maxPoints}`
              : "Incorrect"}
        </span>
      </header>
      <dl className="grid grid-cols-1 gap-1 text-sm">
        {lines.map(({ label, text }) => (
          <div
            key={label}
            className="grid grid-cols-1 gap-0.5 sm:grid-cols-[9rem_1fr]"
          >
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="wrap-anywhere whitespace-pre-line">{text}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}
