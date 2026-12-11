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
  parseSavedTest,
  saveTest,
  secondsRemaining,
  unansweredCount,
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
const finish: TestRunAction = { type: "finish" };
const isTestFinished = (state: TestRunState) => state.finished;
/** A matching answer with these cards' pairs made. */
const pairs = (made: number[], mistakes = 0): Answer => ({
  type: "matching",
  terms: made,
  definitions: made,
  mistakes,
});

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

  it("moves on with or without an answer, within the test", () => {
    const skipped = run(start(), next);
    expect(skipped.position).toBe(1);
    expect(unansweredCount(skipped)).toBe(4);
    const end = run(skipped, next, next);
    expect(end.position).toBe(3);
    expect(run(end, next)).toBe(end);
    expect(run(end, { type: "goTo", position: 1 }).position).toBe(1);
    for (const position of [-1, 4, 3]) {
      expect(run(end, { type: "goTo", position })).toBe(end);
    }
  });

  it("goes back, keeping answers, and can't go before the first", () => {
    const state = run(start(), tf(true), next, mc(3), previous);
    expect(state.position).toBe(0);
    expect(state.answers[0]).toEqual({ type: "trueFalse", value: true });
    expect(state.answers[1]).toEqual({ type: "multipleChoice", choice: 3 });
    expect(run(state, previous)).toBe(state);
  });

  it("finishes only when asked, and then stays as it is", () => {
    const two = startTestRun(questions.slice(0, 2));
    const state = run(two, tf(true), next, mc(2), finish);
    expect(isTestFinished(state)).toBe(true);
    expect(currentQuestion(state)).toBeUndefined();
    expect(answeredCount(state)).toBe(2);
    for (const action of [next, previous, tf(true), finish]) {
      expect(run(state, action)).toBe(state);
    }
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
      pairs([]),
    ];
    for (const answer of answers) {
      expect(run(written, { type: "answer", answer })).toBe(written);
      expect(fitsQuestion(answer, questions[2])).toBe(false);
    }
    const matching = startTestRun([questions[3]]);
    for (const answer of [
      { type: "written", text: "x" },
      pairs([0], -1),
      pairs([0], 1.5),
      pairs([4]),
      { type: "matching", terms: [0], definitions: [], mistakes: 0 },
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
  const matched = (made: number[], mistakes = 0): TestRunAction => ({
    type: "answer",
    answer: pairs(made, mistakes),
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
  });

  it("counts a matching question as answered once every pair is made", () => {
    const only = startTestRun([questions[3]]);
    expect(isAnswered(only)).toBe(false);
    const part = run(only, matched([0], 1));
    expect(part.answers[0]).toEqual(pairs([0], 1));
    expect(isAnswered(part)).toBe(false);
    expect(isAnswered(run(part, matched([0, 1], 2)))).toBe(true);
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
    expect(clean.mistakes).toBe(0);
  });
});

describe("restart", () => {
  it("starts the same questions again with no answers", () => {
    const state = run(
      startTestRun([questions[0], questions[1]]),
      tf(true),
      next,
      mc(1),
      finish,
    );
    const again = run(state, { type: "restart", now: 0 });
    expect(again.questions).toBe(state.questions);
    expect(again.position).toBe(0);
    expect(again.answers).toEqual([null, null]);
    expect(isTestFinished(again)).toBe(false);
  });
});

describe("time limit", () => {
  const timed = () => startTestRun(questions, { limit: 60, now: 1000 });

  it("counts down from the start", () => {
    expect(secondsRemaining(timed(), 1000)).toBe(60);
    expect(secondsRemaining(timed(), 1500)).toBe(60);
    expect(secondsRemaining(timed(), 60_500)).toBe(1);
    expect(secondsRemaining(timed(), 90_000)).toBe(0);
    expect(secondsRemaining(start(), 90_000)).toBeNull();
  });

  it("finishes the test when it runs out, keeping the answers", () => {
    const state = run(timed(), tf(true));
    expect(run(state, { type: "tick", now: 60_999 })).toBe(state);
    const over = run(state, { type: "tick", now: 61_000 });
    expect(over.finished).toBe(true);
    expect(over.answers[0]).toEqual({ type: "trueFalse", value: true });
    const forever = start();
    expect(run(forever, { type: "tick", now: 1e15 })).toBe(forever);
  });

  it("gives the full time again on a retry", () => {
    const again = run(timed(), finish, { type: "restart", now: 500_000 });
    expect(secondsRemaining(again, 500_000)).toBe(60);
  });
});

describe("a saved test", () => {
  const state = run(start(), tf(true), next);

  it("comes back as it was, for the same cards", () => {
    expect(parseSavedTest(saveTest(state, "v1"), "v1")).toEqual(state);
  });

  it("is dropped if the cards changed, it's finished, or it's nonsense", () => {
    expect(parseSavedTest(saveTest(state, "v1"), "v2")).toBeNull();
    expect(parseSavedTest(saveTest(run(state, finish), "v1"), "v1")).toBeNull();
    for (const text of [null, "", "{", "{}", "null", '{"signature":"v1"}']) {
      expect(parseSavedTest(text, "v1")).toBeNull();
    }
  });
});
