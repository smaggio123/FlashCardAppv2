import { type AnswerChecks, isCorrectAnswer } from "./answers";
import type { Question } from "./test-generator";

/**
 * Taking a test: one question at a time, answers kept as they're given
 * (nothing is marked until the end). The user can move to any question,
 * answer or skip it, and change answers, until the test is finished: by
 * them, or by the optional time limit. A test stays under way (and is saved,
 * see `parseSavedTest`) until it's finished or cancelled.
 *
 * Matching and written questions are graded the way their study modes
 * are: a written answer by `isCorrectAnswer` (the same check Learn and
 * Written use), and a matching question by the pairs made and the mistakes
 * counted by the matching reducer on the way.
 */
export type Answer =
  | { type: "trueFalse"; value: boolean }
  /** `choice` is the card whose definition was picked. */
  | { type: "multipleChoice"; choice: number }
  /** What was typed (it counts as answered once it isn't blank). */
  | { type: "written"; text: string }
  /**
   * The cards whose terms and definitions have been matched so far, and the
   * wrong pairs on the way.
   */
  | {
      type: "matching";
      terms: number[];
      definitions: number[];
      mistakes: number;
    };

export type TestRunState = {
  questions: Question[];
  /** The question being shown. */
  position: number;
  /** One slot per question: its answer, or null if there's none. */
  answers: (Answer | null)[];
  finished: boolean;
  /** The time limit in seconds, or null for none. */
  limit: number | null;
  /** When the time runs out (ms since 1970), or null with no limit. */
  deadline: number | null;
};

export type TestRunAction =
  | { type: "answer"; answer: Answer }
  | { type: "next" }
  | { type: "previous" }
  | { type: "goTo"; position: number }
  | { type: "finish" }
  /** Time has passed; finishes the test if the limit is up. */
  | { type: "tick"; now: number }
  /** Take the same questions again, with no answers. */
  | { type: "restart"; now: number };

export function startTestRun(
  questions: Question[],
  { limit = null, now = 0 }: { limit?: number | null; now?: number } = {},
): TestRunState {
  return {
    questions,
    position: 0,
    answers: questions.map(() => null),
    finished: false,
    limit,
    deadline: limit === null ? null : now + limit * 1000,
  };
}

export function currentQuestion(state: TestRunState): Question | undefined {
  return state.finished ? undefined : state.questions[state.position];
}

/**
 * Whether a question is fully answered: a written answer must not be blank,
 * and a matching question needs every pair made.
 */
export function isAnswerComplete(question: Question, answer: Answer | null) {
  if (answer === null) return false;
  if (answer.type === "written") return answer.text.trim() !== "";
  if (answer.type === "matching") {
    return (
      question.type === "matching" &&
      answer.terms.length === question.cards.length
    );
  }
  return true;
}

export function isAnswered(state: TestRunState, position = state.position) {
  const question = state.questions[position];
  return (
    question !== undefined &&
    isAnswerComplete(question, state.answers[position] ?? null)
  );
}

export function answeredCount(state: TestRunState) {
  return state.questions.filter((_, i) => isAnswered(state, i)).length;
}

export function unansweredCount(state: TestRunState) {
  return state.questions.length - answeredCount(state);
}

/** Seconds left, rounded up and never negative; null with no limit. */
export function secondsRemaining(state: TestRunState, now: number) {
  return state.deadline === null
    ? null
    : Math.max(Math.ceil((state.deadline - now) / 1000), 0);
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
        answer.terms.length === answer.definitions.length &&
        [...answer.terms, ...answer.definitions].every((card) =>
          question.cards.includes(card),
        ) &&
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

export function testRunReducer(
  state: TestRunState,
  action: TestRunAction,
): TestRunState {
  if (action.type === "restart") {
    return startTestRun(state.questions, {
      limit: state.limit,
      now: action.now,
    });
  }
  if (state.finished) return state;
  const goTo = (position: number) =>
    position >= 0 &&
    position < state.questions.length &&
    position !== state.position
      ? { ...state, position }
      : state;
  switch (action.type) {
    case "answer": {
      const question = state.questions[state.position];
      if (!question || !fitsQuestion(action.answer, question)) return state;
      const answers = [...state.answers];
      answers[state.position] = action.answer;
      return { ...state, answers };
    }
    case "next":
      return goTo(state.position + 1);
    case "previous":
      return goTo(state.position - 1);
    case "goTo":
      return goTo(action.position);
    case "finish":
      return { ...state, finished: true };
    case "tick":
      return state.deadline !== null && action.now >= state.deadline
        ? { ...state, finished: true }
        : state;
  }
}

/**
 * A test saved by this app, or null for anything else. `signature` stands
 * for the cards it was made from: after the set changes, an old test no
 * longer fits and is dropped.
 */
export function saveTest(state: TestRunState, signature: string) {
  return JSON.stringify({ signature, state });
}

export function parseSavedTest(
  text: string | null,
  signature: string,
): TestRunState | null {
  if (!text) return null;
  try {
    const saved = JSON.parse(text);
    if (saved?.signature !== signature) return null;
    const state = saved.state as TestRunState;
    const fits =
      Array.isArray(state.questions) &&
      Array.isArray(state.answers) &&
      state.answers.length === state.questions.length &&
      Number.isInteger(state.position) &&
      state.position >= 0 &&
      state.position < state.questions.length &&
      !state.finished;
    return fits ? state : null;
  } catch {
    return null;
  }
}
