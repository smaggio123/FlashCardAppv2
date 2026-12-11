import { describe, expect, it } from "vitest";
import { generateTest } from "./test-generator";
import type { Question } from "./test-generator";
import { questionPoints, scoreTest } from "./test-score";
import type { Answer } from "./test-run";

const cards = [
  { term: "été", definition: "summer" },
  { term: "Le chat", definition: "the cat" },
  { term: "Oui", definition: "yes" },
  { term: "Non", definition: "no" },
];

const trueFalse = (card: number, shown: number): Question => ({
  type: "trueFalse",
  card,
  shown,
  isTrue: card === shown,
});
const multipleChoice: Question = {
  type: "multipleChoice",
  card: 2,
  options: [0, 2, 3, 1],
};
const written: Question = { type: "written", card: 0, answerWith: "term" };
const matching: Question = {
  type: "matching",
  cards: [0, 1, 2],
  definitions: [2, 0, 1],
};

/** Whether an answer gets full marks. */
const gradeQuestion = (
  question: Question,
  answer: Answer | null,
  set: Parameters<typeof questionPoints>[2],
) =>
  questionPoints(question, answer, set) ===
  (question.type === "matching" ? question.cards.length : 1);

/** A matching answer with the first `pairs` of the question's cards made. */
const made = (mistakes: number, pairs = 3): Answer => ({
  type: "matching",
  terms: [0, 1, 2].slice(0, pairs),
  definitions: [0, 1, 2].slice(0, pairs),
  mistakes,
});

describe("questionPoints", () => {
  it("true/false is right when the answer matches whether it's true", () => {
    const yes: Answer = { type: "trueFalse", value: true };
    const no: Answer = { type: "trueFalse", value: false };
    expect(gradeQuestion(trueFalse(1, 1), yes, cards)).toBe(true);
    expect(gradeQuestion(trueFalse(1, 1), no, cards)).toBe(false);
    expect(gradeQuestion(trueFalse(1, 3), no, cards)).toBe(true);
    expect(gradeQuestion(trueFalse(1, 3), yes, cards)).toBe(false);
  });

  it("multiple choice is right only for the term's own definition", () => {
    const pick = (choice: number): Answer => ({
      type: "multipleChoice",
      choice,
    });
    expect(gradeQuestion(multipleChoice, pick(2), cards)).toBe(true);
    for (const wrong of [0, 3, 1]) {
      expect(gradeQuestion(multipleChoice, pick(wrong), cards)).toBe(false);
    }
  });

  it("written answers use Learn's comparison", () => {
    const typed = (text: string): Answer => ({ type: "written", text });
    expect(gradeQuestion(written, typed("été"), cards)).toBe(true);
    expect(gradeQuestion(written, typed("  ÉTÉ "), cards)).toBe(true);
    expect(gradeQuestion(written, typed("ete"), cards)).toBe(true);
    const strict = cards.map((card) => ({ ...card, matchAccents: true }));
    expect(gradeQuestion(written, typed("ete"), strict)).toBe(false);
    expect(gradeQuestion(written, typed("summer"), cards)).toBe(false);
    expect(gradeQuestion(written, typed(""), cards)).toBe(false);
  });

  it("a written question can ask for the definition", () => {
    const q: Question = { type: "written", card: 1, answerWith: "definition" };
    expect(gradeQuestion(q, { type: "written", text: "The  CAT" }, cards)).toBe(
      true,
    );
  });

  it("matching gives a point a pair, less one a mistake, never below 0", () => {
    expect(questionPoints(matching, made(0), cards)).toBe(3);
    expect(questionPoints(matching, made(1), cards)).toBe(2);
    expect(questionPoints(matching, made(5), cards)).toBe(0);
    // Left part way: the pairs made still count.
    expect(questionPoints(matching, made(0, 2), cards)).toBe(2);
    expect(questionPoints(matching, made(1, 0), cards)).toBe(0);
  });

  it("no answer, or the wrong kind of answer, is wrong", () => {
    expect(gradeQuestion(trueFalse(0, 0), null, cards)).toBe(false);
    expect(gradeQuestion(written, { type: "written", text: "  " }, cards)).toBe(
      false,
    );
    expect(
      gradeQuestion(multipleChoice, { type: "trueFalse", value: true }, cards),
    ).toBe(false);
    expect(
      gradeQuestion(matching, { type: "written", text: "été" }, cards),
    ).toBe(false);
  });
});

describe("scoreTest", () => {
  const questions = [trueFalse(0, 0), multipleChoice, written, matching];

  it("counts right answers across all four types", () => {
    const score = scoreTest(
      questions,
      [
        { type: "trueFalse", value: true },
        { type: "multipleChoice", choice: 1 },
        { type: "written", text: "été" },
        made(0),
      ],
      cards,
    );
    expect(score.results.map((r) => r.correct)).toEqual([
      true,
      false,
      true,
      true,
    ]);
    // Three pairs make the matching question worth 3 of the 6 points.
    expect(score).toMatchObject({ points: 5, maxPoints: 6, percent: 83 });
    expect(score.results[1].question).toBe(multipleChoice);
    expect(score.results[1].answer).toEqual({
      type: "multipleChoice",
      choice: 1,
    });
  });

  it("scores perfect, zero and unanswered tests", () => {
    const right: Answer[] = [
      { type: "trueFalse", value: true },
      { type: "multipleChoice", choice: 2 },
      { type: "written", text: "été" },
      made(0),
    ];
    expect(scoreTest(questions, right, cards)).toMatchObject({
      points: 6,
      percent: 100,
    });
    expect(scoreTest(questions, [null, null, null, null], cards)).toMatchObject(
      { points: 0, maxPoints: 6, percent: 0 },
    );
    // Missing slots count as unanswered.
    expect(scoreTest(questions, [], cards).points).toBe(0);
  });

  it("rounds the percentage and handles an empty test", () => {
    const three = [trueFalse(0, 0), trueFalse(1, 1), trueFalse(2, 2)];
    const yes: Answer = { type: "trueFalse", value: true };
    const no: Answer = { type: "trueFalse", value: false };
    expect(scoreTest(three, [yes, no, no], cards).percent).toBe(33);
    expect(scoreTest(three, [yes, yes, no], cards).percent).toBe(67);
    expect(scoreTest([], [], cards)).toMatchObject({
      points: 0,
      maxPoints: 0,
      percent: 0,
    });
  });

  it("gives full marks to the correct answers of a generated test", () => {
    const test = generateTest(
      cards,
      { trueFalse: 6, multipleChoice: 6, matching: 3, written: 6 },
      Math.random,
    );
    const correct = test.map((q): Answer => {
      switch (q.type) {
        case "trueFalse":
          return { type: "trueFalse", value: q.isTrue };
        case "multipleChoice":
          return { type: "multipleChoice", choice: q.card };
        case "written":
          return {
            type: "written",
            text: cards[q.card][q.answerWith],
          };
        case "matching":
          return {
            type: "matching",
            terms: q.cards,
            definitions: q.cards,
            mistakes: 0,
          };
      }
    });
    const score = scoreTest(test, correct, cards);
    expect(score.results.every((r) => r.correct)).toBe(true);
    expect(score.percent).toBe(100);
  });
});
