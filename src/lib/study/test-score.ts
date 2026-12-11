import type { AnswerChecks } from "./answers";
import type { Question } from "./test-generator";
import {
  type Answer,
  hasAnswer,
  isMatchingPerfect,
  isWrittenCorrect,
} from "./test-run";

/**
 * Scoring a finished test. Every question is worth one point and is
 * either right or wrong, graded the way its study mode grades it:
 * - true/false: the answer says whether the statement is true;
 * - multiple choice: the picked definition belongs to the term's card;
 * - written: Learn's comparison (`isCorrectAnswer`, with the
 *   card's case and accent settings);
 * - matching: no wrong pairs on the way (a pair that took a second try
 *   makes the question wrong, as the game counts it as a mistake).
 * A question with no answer scores as wrong.
 */
export type QuestionResult = {
  question: Question;
  answer: Answer | null;
  correct: boolean;
};

export type TestScore = {
  results: QuestionResult[];
  correct: number;
  total: number;
  /** Whole percent, rounded; 0 for an empty test. */
  percent: number;
};

type CardText = { term: string; definition: string } & AnswerChecks;

export function gradeQuestion(
  question: Question,
  answer: Answer | null,
  cards: CardText[],
): boolean {
  if (!hasAnswer(answer)) return false;
  switch (question.type) {
    case "trueFalse":
      return answer.type === "trueFalse" && answer.value === question.isTrue;
    case "multipleChoice":
      return (
        answer.type === "multipleChoice" && answer.choice === question.card
      );
    case "written":
      return (
        answer.type === "written" &&
        isWrittenCorrect(answer.text, question, cards)
      );
    case "matching":
      return answer.type === "matching" && isMatchingPerfect(answer);
  }
}

export function scoreTest(
  questions: Question[],
  answers: (Answer | null)[],
  cards: CardText[],
): TestScore {
  const results = questions.map((question, i) => {
    const answer = answers[i] ?? null;
    return {
      question,
      answer,
      correct: gradeQuestion(question, answer, cards),
    };
  });
  const correct = results.filter((r) => r.correct).length;
  const total = questions.length;
  return {
    results,
    correct,
    total,
    percent: total === 0 ? 0 : Math.round((correct / total) * 100),
  };
}
