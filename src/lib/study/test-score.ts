import type { AnswerChecks } from "./answers";
import type { Question } from "./test-generator";
import { type Answer, isWrittenCorrect } from "./test-run";

/**
 * Scoring a finished test, graded the way each study mode grades:
 * - true/false: one point; the answer says whether the statement is true;
 * - multiple choice: one point; the picked definition belongs to the term;
 * - written: one point; Learn's comparison (`isCorrectAnswer`, with the
 *   card's case and accent settings);
 * - matching: a point per pair made, less one for each wrong pair tried
 *   (never below zero).
 * A question with no answer scores nothing.
 */
export type QuestionResult = {
  question: Question;
  answer: Answer | null;
  points: number;
  maxPoints: number;
  /** Full marks. */
  correct: boolean;
};

export type TestScore = {
  results: QuestionResult[];
  points: number;
  maxPoints: number;
  /** Whole percent, rounded; 0 for an empty test. */
  percent: number;
};

type CardText = { term: string; definition: string } & AnswerChecks;

export function maxPoints(question: Question) {
  return question.type === "matching" ? question.cards.length : 1;
}

export function questionPoints(
  question: Question,
  answer: Answer | null,
  cards: CardText[],
): number {
  if (answer === null) return 0;
  const point = (right: boolean) => (right ? 1 : 0);
  switch (question.type) {
    case "trueFalse":
      return point(
        answer.type === "trueFalse" && answer.value === question.isTrue,
      );
    case "multipleChoice":
      return point(
        answer.type === "multipleChoice" && answer.choice === question.card,
      );
    case "written":
      return point(
        answer.type === "written" &&
          answer.text.trim() !== "" &&
          isWrittenCorrect(answer.text, question, cards),
      );
    case "matching":
      return answer.type === "matching"
        ? Math.max(answer.terms.length - answer.mistakes, 0)
        : 0;
  }
}

export function scoreTest(
  questions: Question[],
  answers: (Answer | null)[],
  cards: CardText[],
): TestScore {
  const results = questions.map((question, i) => {
    const answer = answers[i] ?? null;
    const points = questionPoints(question, answer, cards);
    const max = maxPoints(question);
    return {
      question,
      answer,
      points,
      maxPoints: max,
      correct: points === max,
    };
  });
  const points = results.reduce((sum, r) => sum + r.points, 0);
  const total = results.reduce((sum, r) => sum + r.maxPoints, 0);
  return {
    results,
    points,
    maxPoints: total,
    percent: total === 0 ? 0 : Math.round((points / total) * 100),
  };
}
