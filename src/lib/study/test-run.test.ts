import { describe, expect, it } from "vitest";
import type { Question } from "./test-generator";
import {
  type Answer,
  type TestRunAction,
  type TestRunState,
  answeredCount,
  currentQuestion,
  fitsQuestion,
  isAnswered,
  isTestFinished,
  startTestRun,
  testRunReducer,
} from "./test-run";

const questions: Question[] = [
  { type: "trueFalse", card: 0, shown: 1, isTrue: false },
  { type: "multipleChoice", card: 2, options: [3, 2, 0, 1] },
  { type: "written", card: 1, answerWith: "term" },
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
    expect(state.answers).toEqual([null, null, null]);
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

  it("can't answer matching or written questions yet", () => {
    const last = startTestRun(questions.slice(2));
    const answers: Answer[] = [
      { type: "trueFalse", value: true },
      { type: "multipleChoice", choice: 1 },
    ];
    for (const answer of answers) {
      expect(run(last, { type: "answer", answer })).toBe(last);
      expect(fitsQuestion(answer, questions[2])).toBe(false);
    }
  });
});
