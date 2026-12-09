import { describe, expect, it } from "vitest";
import {
  type LearnAction,
  type LearnState,
  correctCount,
  currentCard,
  isFinished,
  learnReducer,
  startLearn,
} from "./learn";

const right: LearnAction = { type: "check", correct: true };
const wrong: LearnAction = { type: "check", correct: false };
const reveal: LearnAction = { type: "reveal" };
const next: LearnAction = { type: "continue" };
const copied: LearnAction = { type: "copy", matches: true };
const miscopied: LearnAction = { type: "copy", matches: false };

const run = (state: LearnState, ...actions: LearnAction[]) =>
  actions.reduce(learnReducer, state);

describe("learnReducer", () => {
  it("starts a round of every card, in order", () => {
    const state = startLearn(3);
    expect(state.round).toEqual([0, 1, 2]);
    expect(currentCard(state)).toBe(0);
    expect(state.status).toBe("answering");
  });

  it("marks a correct answer, then moves on", () => {
    const checked = run(startLearn(3), right);
    expect(checked.status).toBe("correct");
    expect(checked.missed).toEqual([]);
    const moved = run(checked, next);
    expect(currentCard(moved)).toBe(1);
    expect(moved.status).toBe("answering");
  });

  it("counts wrong answers and revealed cards as missed", () => {
    const state = run(startLearn(3), wrong);
    expect(state.status).toBe("incorrect");
    expect(state.missed).toEqual([0]);
    const revealed = run(state, copied, reveal);
    expect(revealed.status).toBe("revealed");
    expect(revealed.missed).toEqual([0, 1]);
  });

  it("doesn't move on before the card is answered or revealed", () => {
    expect(run(startLearn(3), next)).toEqual(startLearn(3));
  });

  it("answers each card only once", () => {
    // A second check, or Show after answering, changes nothing.
    const once = run(startLearn(3), right);
    expect(run(once, wrong)).toBe(once);
    expect(run(once, reveal)).toBe(once);
    const missed = run(startLearn(3), wrong);
    expect(run(missed, wrong, reveal).missed).toEqual([0]);
  });

  it("after a miss, moves on only once the term is copied correctly", () => {
    for (const miss of [wrong, reveal]) {
      const missed = run(startLearn(3), miss);
      // Continue alone doesn't move on, and neither does a wrong copy.
      expect(run(missed, next)).toBe(missed);
      expect(run(missed, miscopied, miscopied)).toBe(missed);
      const moved = run(missed, miscopied, copied);
      expect(currentCard(moved)).toBe(1);
      expect(moved.status).toBe("answering");
      // Still counts as missed.
      expect(moved.missed).toEqual([0]);
    }
  });

  it("only asks for a copy after a miss", () => {
    const fresh = startLearn(3);
    expect(run(fresh, copied)).toBe(fresh);
    const right1 = run(fresh, right);
    expect(run(right1, copied)).toBe(right1);
  });

  it("finishes after the last card, with a score", () => {
    const state = run(startLearn(3), right, next, wrong, copied, right, next);
    expect(isFinished(state)).toBe(true);
    expect(currentCard(state)).toBeUndefined();
    expect(correctCount(state)).toBe(2);
    expect(state.missed).toEqual([1]);
    // Nothing more to answer.
    expect(run(state, right, reveal, copied)).toBe(state);
  });

  it("practises only the missed cards next", () => {
    const done = run(startLearn(4), wrong, copied, right, next, reveal, copied);
    const finished = run(done, right, next);
    const practice = run(finished, { type: "practiceMissed" });
    expect(practice.round).toEqual([0, 2]);
    expect(currentCard(practice)).toBe(0);
    expect(practice.missed).toEqual([]);
    expect(practice.total).toBe(4);
  });

  it("can't practise missed cards mid-round or when none were missed", () => {
    const midRound = run(startLearn(3), wrong);
    expect(run(midRound, { type: "practiceMissed" })).toBe(midRound);
    const perfect = run(startLearn(1), right, next);
    expect(run(perfect, { type: "practiceMissed" })).toBe(perfect);
  });

  it("restarts with every card, even from a practice round", () => {
    const practice = run(
      startLearn(3),
      wrong,
      copied,
      right,
      next,
      right,
      next,
      {
        type: "practiceMissed",
      },
    );
    expect(run(practice, { type: "restart" })).toEqual(startLearn(3));
  });
});

describe("correctCount", () => {
  it("counts the card just checked, but not one still being answered", () => {
    expect(correctCount(startLearn(3))).toBe(0);
    expect(correctCount(run(startLearn(3), right))).toBe(1);
    expect(correctCount(run(startLearn(3), right, next))).toBe(1);
    expect(correctCount(run(startLearn(3), wrong))).toBe(0);
    expect(correctCount(run(startLearn(3), right, next, reveal))).toBe(1);
  });
});
