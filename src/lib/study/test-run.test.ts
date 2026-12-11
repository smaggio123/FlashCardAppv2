import { describe, expect, it } from "vitest";
import { isCorrectAnswer } from "./answers";
import {
  type MatchingState,
  type Side,
  isRoundComplete,
  matchingForQuestion,
  matchingReducer,
} from "./matching";
import type { Question } from "./test-generator";
import {
  type Answer,
  type TestRunAction,
  type TestRunState,
  answeredCount,
  currentQuestion,
  fitsQuestion,
  isAnswered,
  isMatchingPerfect,
  isTestFinished,
  isWrittenCorrect,
  startTestRun,
  testRunReducer,
  writtenExpected,
} from "./test-run";

const questions: Question[] = [
  { type: "trueFalse", card: 0, shown: 1, isTrue: false },
  { type: "multipleChoice", card: 2, options: [3, 2, 0, 1] },
  { type: "written", card: 1, answerWith: "term" },
  { type: "matching", cards: [0, 1], definitions: [1, 0] },
];

const tf = (value: boolean): TestRunAction => ({
  type: "answer",
  answer: { type: "trueFalse", value },
});
const mc = (choice: number): TestRunAction => ({
  type: "answer",
  answer: { type: "multipleChoice", choice },
});
const next: TestRunAction = { type: "next" };
const previous: TestRunAction = { type: "previous" };

const run = (state: TestRunState, ...actions: TestRunAction[]) =>
  actions.reduce(testRunReducer, state);
const start = () => startTestRun(questions);

describe("testRunReducer", () => {
  it("starts on the first question with nothing answered", () => {
    const state = start();
    expect(currentQuestion(state)).toBe(questions[0]);
    expect(state.answers).toEqual([null, null, null, null]);
    expect(isTestFinished(state)).toBe(false);
    expect(answeredCount(state)).toBe(0);
  });

  it("records an answer without moving on", () => {
    const state = run(start(), tf(false));
    expect(state.answers[0]).toEqual({ type: "trueFalse", value: false });
    expect(state.position).toBe(0);
    expect(isAnswered(state)).toBe(true);
    expect(answeredCount(state)).toBe(1);
  });

  it("lets an answer be changed", () => {
    const state = run(start(), tf(true), tf(false));
    expect(state.answers[0]).toEqual({ type: "trueFalse", value: false });
    expect(answeredCount(state)).toBe(1);
  });

  it("only moves forward from an answered question", () => {
    const blank = start();
    expect(run(blank, next)).toBe(blank);
    const moved = run(blank, tf(true), next);
    expect(moved.position).toBe(1);
    expect(run(moved, next)).toBe(moved);
  });

  it("goes back, keeping answers, and can't go before the first", () => {
    const state = run(start(), tf(true), next, mc(3), previous);
    expect(state.position).toBe(0);
    expect(state.answers[0]).toEqual({ type: "trueFalse", value: true });
    expect(state.answers[1]).toEqual({ type: "multipleChoice", choice: 3 });
    expect(run(state, previous)).toBe(state);
  });

  it("finishes when moving forward from the last question", () => {
    const two = startTestRun(questions.slice(0, 2));
    const state = run(two, tf(true), next, mc(2), next);
    expect(isTestFinished(state)).toBe(true);
    expect(currentQuestion(state)).toBeUndefined();
    expect(answeredCount(state)).toBe(2);
    // Nothing more to do once finished, except look back.
    expect(run(state, next)).toBe(state);
    expect(run(state, tf(true))).toBe(state);
    expect(run(state, previous).position).toBe(1);
  });

  it("ignores answers of the wrong kind", () => {
    const state = start();
    expect(run(state, mc(3))).toBe(state);
    const second = run(state, tf(true), next);
    expect(run(second, tf(true))).toBe(second);
  });

  it("ignores a choice that isn't one of the options", () => {
    const second = run(start(), tf(true), next);
    expect(run(second, mc(9))).toBe(second);
    expect(run(second, mc(0)).answers[1]).toEqual({
      type: "multipleChoice",
      choice: 0,
    });
  });

  it("ignores answers of the wrong kind for written and matching", () => {
    const written = startTestRun([questions[2]]);
    const answers: Answer[] = [
      { type: "trueFalse", value: true },
      { type: "multipleChoice", choice: 1 },
      { type: "matching", mistakes: 0 },
    ];
    for (const answer of answers) {
      expect(run(written, { type: "answer", answer })).toBe(written);
      expect(fitsQuestion(answer, questions[2])).toBe(false);
    }
    const matching = startTestRun([questions[3]]);
    for (const answer of [
      { type: "written", text: "x" },
      { type: "matching", mistakes: -1 },
      { type: "matching", mistakes: 1.5 },
    ] as Answer[]) {
      expect(run(matching, { type: "answer", answer })).toBe(matching);
    }
  });
});

describe("written and matching answers", () => {
  const written = (text: string): TestRunAction => ({
    type: "answer",
    answer: { type: "written", text },
  });
  const matched = (mistakes: number): TestRunAction => ({
    type: "answer",
    answer: { type: "matching", mistakes },
  });

  it("counts a written answer once it isn't blank", () => {
    const only = startTestRun([questions[2]]);
    expect(run(only, written("")).answers[0]).toEqual({
      type: "written",
      text: "",
    });
    for (const blank of ["", "   ", "\n"]) {
      const state = run(only, written(blank));
      expect(isAnswered(state)).toBe(false);
      expect(answeredCount(state)).toBe(0);
      expect(run(state, next)).toBe(state);
    }
    const typed = run(only, written("Term 2"));
    expect(isAnswered(typed)).toBe(true);
    expect(answeredCount(typed)).toBe(1);
    // Typing again replaces it; clearing the box un-answers it.
    expect(run(typed, written("Term 22")).answers[0]).toEqual({
      type: "written",
      text: "Term 22",
    });
    expect(isAnswered(run(typed, written("")))).toBe(false);
    expect(isTestFinished(run(typed, next))).toBe(true);
  });

  it("records a finished matching question with its mistakes", () => {
    const only = startTestRun([questions[3]]);
    expect(isAnswered(only)).toBe(false);
    const done = run(only, matched(2));
    expect(done.answers[0]).toEqual({ type: "matching", mistakes: 2 });
    expect(isAnswered(done)).toBe(true);
    expect(isTestFinished(run(done, next))).toBe(true);
  });
});

describe("grading matches the study modes", () => {
  const cards = [
    { term: "été", definition: "summer" },
    { term: "Le chat", definition: "the cat" },
  ];
  const written = (card: number, answerWith: "term" | "definition") =>
    ({ type: "written", card, answerWith }) as const;

  it("written answers are checked by Learn's comparison", () => {
    const typed = [
      "été",
      "ÉTÉ",
      "  été  ",
      "ete",
      "été",
      "été!",
      "",
      "   ",
      "Le chat",
    ];
    for (const text of typed) {
      expect(isWrittenCorrect(text, written(0, "term"), cards)).toBe(
        isCorrectAnswer(text, "été"),
      );
    }

    // The card's own settings count.
    const strict = [{ ...cards[0], matchAccents: true }];
    expect(isWrittenCorrect("ete", written(0, "term"), cards)).toBe(true);
    expect(isWrittenCorrect("ete", written(0, "term"), strict)).toBe(false);
    // Case, spacing and accents behave as in Learn and Written.
    expect(isWrittenCorrect("  ÉTÉ ", written(0, "term"), cards)).toBe(true);
    expect(isWrittenCorrect("ete", written(0, "term"), cards)).toBe(true);
    expect(isWrittenCorrect("", written(0, "term"), cards)).toBe(false);
    expect(isWrittenCorrect("THE   cat", written(1, "definition"), cards)).toBe(
      true,
    );
    expect(writtenExpected(written(1, "term"), cards)).toBe("Le chat");
  });

  it("a matching question's mistakes are the matching game's, played by its reducer", () => {
    // The same clicks in the game and in a question give the same count.
    const keys = [0, 1, 2, 3, 4];
    const clicks = (state: MatchingState, ...picks: [Side, number][]) =>
      picks.reduce(
        (s, [side, card]) => matchingReducer(s, { type: "select", side, card }),
        state,
      );
    const question = matchingForQuestion(keys, [3, 1, 4], [4, 3, 1]);
    expect(question.current).toEqual({
      terms: [3, 1, 4],
      definitions: [4, 3, 1],
    });
    const played = clicks(
      question,
      ["term", 3],
      ["definition", 1], // wrong
      ["definition", 1], // deselect
      ["term", 3],
      ["definition", 3],
      ["term", 1],
      ["definition", 4], // wrong
      ["term", 4],
      ["term", 1],
      ["definition", 1],
      ["term", 4],
      ["definition", 4],
    );
    expect(isRoundComplete(played)).toBe(true);
    expect(played.mistakes).toBe(2);
    expect(
      isMatchingPerfect({ type: "matching", mistakes: played.mistakes }),
    ).toBe(false);

    // Cards outside the question can't be picked.
    expect(clicks(question, ["term", 0])).toBe(question);
    // A clean run has no mistakes, so it counts as right.
    const clean = clicks(
      question,
      ["term", 3],
      ["definition", 3],
      ["term", 1],
      ["definition", 1],
      ["term", 4],
      ["definition", 4],
    );
    expect(isRoundComplete(clean)).toBe(true);
    expect(
      isMatchingPerfect({ type: "matching", mistakes: clean.mistakes }),
    ).toBe(true);
  });
});

describe("restart", () => {
  it("starts the same questions again with no answers", () => {
    let state = startTestRun([questions[0], questions[1]]);
    state = run(state, {
      type: "answer",
      answer: { type: "trueFalse", value: true },
    });
    state = run(state, next);
    state = run(state, {
      type: "answer",
      answer: { type: "multipleChoice", choice: 1 },
    });
    state = run(state, next);
    expect(isTestFinished(state)).toBe(true);
    const again = run(state, { type: "restart" });
    expect(again.questions).toBe(state.questions);
    expect(again.position).toBe(0);
    expect(again.answers).toEqual([null, null]);
    expect(isTestFinished(again)).toBe(false);
  });
});
