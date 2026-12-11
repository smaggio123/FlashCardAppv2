import { type AnswerChecks, isCorrectAnswer } from "./answers";
import type { Question } from "./test-generator";

/**
 * Taking a test: one question at a time, answers kept as they're given
 * (nothing is marked until the end; scoring is a later step). The user
 * can go back and change an answer, but can't move forward from a
 * question until it's answered. Moving forward from the last question
 * finishes the test.
 *
 * Matching and written questions are graded the way their study modes
 * are: a written answer by `isCorrectAnswer` (the same check Learn and
 * Written use), and a matching question by the mistakes counted by
 * the matching reducer as the pairs are made.
 */
export type Answer =
  | { type: "trueFalse"; value: boolean }
  /** `choice` is the card whose definition was picked. */
  | { type: "multipleChoice"; choice: number }
  /** What was typed (it counts as answered once it isn't blank). */
  | { type: "written"; text: string }
  /** Every pair made; `mistakes` is the wrong pairs on the way. */
  | { type: "matching"; mistakes: number };

export type TestRunState = {
  questions: Question[];
  /** The question being shown; equal to the question count once finished. */
  position: number;
  /** One slot per question: its answer, or null if not answered yet. */
  answers: (Answer | null)[];
};

export type TestRunAction =
  | { type: "answer"; answer: Answer }
  | { type: "next" }
  | { type: "previous" }
  /** Take the same questions again, with no answers. */
  | { type: "restart" };

export function startTestRun(questions: Question[]): TestRunState {
  return { questions, position: 0, answers: questions.map(() => null) };
}

export function currentQuestion(state: TestRunState): Question | undefined {
  return state.questions[state.position];
}

export function isTestFinished(state: TestRunState) {
  return state.position >= state.questions.length;
}

/** Whether there's an answer to count: a written one must not be blank. */
export function hasAnswer(answer: Answer | null): answer is Answer {
  if (answer === null) return false;
  return answer.type === "written" ? answer.text.trim() !== "" : true;
}

export function isAnswered(state: TestRunState) {
  return hasAnswer(state.answers[state.position] ?? null);
}

export function answeredCount(state: TestRunState) {
  return state.answers.filter(hasAnswer).length;
}

/** Whether an answer is the right kind for a question. */
export function fitsQuestion(answer: Answer, question: Question) {
  switch (question.type) {
    case "trueFalse":
      return answer.type === "trueFalse";
    case "multipleChoice":
      return (
        answer.type === "multipleChoice" &&
        question.options.includes(answer.choice)
      );
    case "written":
      return answer.type === "written";
    case "matching":
      return (
        answer.type === "matching" &&
        Number.isInteger(answer.mistakes) &&
        answer.mistakes >= 0
      );
  }
}

/** The text a written question is looking for. */
export function writtenExpected(
  question: Extract<Question, { type: "written" }>,
  cards: { term: string; definition: string }[],
) {
  return cards[question.card][question.answerWith];
}

/** Whether typed text is right for a written question: Learn's check. */
export function isWrittenCorrect(
  typed: string,
  question: Extract<Question, { type: "written" }>,
  cards: ({ term: string; definition: string } & AnswerChecks)[],
) {
  return isCorrectAnswer(
    typed,
    writtenExpected(question, cards),
    cards[question.card],
  );
}

/** A matching question counts as right with no wrong pairs, as in the game. */
export function isMatchingPerfect(
  answer: Extract<Answer, { type: "matching" }>,
) {
  return answer.mistakes === 0;
}

export function testRunReducer(
  state: TestRunState,
  action: TestRunAction,
): TestRunState {
  const question = currentQuestion(state);
  switch (action.type) {
    case "answer": {
      if (!question || !fitsQuestion(action.answer, question)) return state;
      const answers = [...state.answers];
      answers[state.position] = action.answer;
      return { ...state, answers };
    }
    case "next":
      if (!question || !isAnswered(state)) return state;
      return { ...state, position: state.position + 1 };
    case "previous":
      if (state.position === 0) return state;
      return { ...state, position: state.position - 1 };
    case "restart":
      return startTestRun(state.questions);
  }
}
