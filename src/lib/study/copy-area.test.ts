import { describe, expect, it } from "vitest";
import {
  type CopyAreaAction,
  type CopyAreaState,
  HIDE_MS,
  copyAreaReducer,
  isDone,
  isTermShown,
  msUntilShown,
  startCopyArea,
} from "./copy-area";

const key = (now: number, correct = false): CopyAreaAction => ({
  type: "type",
  correct,
  now,
});
const expire = (now: number): CopyAreaAction => ({ type: "expire", now });
const next: CopyAreaAction = { type: "next" };

const run = (state: CopyAreaState, ...actions: CopyAreaAction[]) =>
  actions.reduce(copyAreaReducer, state);

describe("copyAreaReducer timer", () => {
  it("shows the term until the user types", () => {
    const state = startCopyArea(2);
    expect(isTermShown(state)).toBe(true);
    expect(msUntilShown(state, 0)).toBeNull();
  });

  it("hides the term on a keystroke and starts the timer", () => {
    const state = run(startCopyArea(2), key(1000));
    expect(isTermShown(state)).toBe(false);
    expect(msUntilShown(state, 1000)).toBe(HIDE_MS);
    expect(msUntilShown(state, 1500)).toBe(HIDE_MS - 500);
  });

  it("resets the timer on each keystroke", () => {
    const state = run(startCopyArea(2), key(1000), key(2000));
    expect(state.hiddenUntil).toBe(2000 + HIDE_MS);
    // The first keystroke's deadline passing doesn't show the term.
    const later = run(state, expire(1000 + HIDE_MS));
    expect(later).toBe(state);
    expect(isTermShown(later)).toBe(false);
  });

  it("shows the term again when the timer runs out", () => {
    const hidden = run(startCopyArea(2), key(1000));
    expect(run(hidden, expire(1000 + HIDE_MS - 1))).toBe(hidden);
    const shown = run(hidden, expire(1000 + HIDE_MS));
    expect(isTermShown(shown)).toBe(true);
    expect(msUntilShown(shown, 5000)).toBeNull();
    // Never negative, if the check comes late.
    expect(msUntilShown(hidden, 9999)).toBe(0);
  });

  it("hides the term again on the next keystroke after it showed", () => {
    const state = run(startCopyArea(2), key(0), expire(HIDE_MS), key(5000));
    expect(isTermShown(state)).toBe(false);
    expect(state.hiddenUntil).toBe(5000 + HIDE_MS);
  });
});

describe("copyAreaReducer correct answers", () => {
  it("shows the term and stops the timer once it's typed correctly", () => {
    const state = run(startCopyArea(2), key(0), key(100, true));
    expect(state.correct).toBe(true);
    expect(isTermShown(state)).toBe(true);
    expect(msUntilShown(state, 200)).toBeNull();
  });

  it("ignores typing after a correct answer", () => {
    const correct = run(startCopyArea(2), key(0, true));
    expect(run(correct, key(100))).toBe(correct);
    expect(run(correct, expire(HIDE_MS * 2))).toBe(correct);
  });

  it("moves on only after a correct answer", () => {
    const typing = run(startCopyArea(2), key(0));
    expect(run(typing, next)).toBe(typing);
    const moved = run(typing, key(100, true), next);
    expect(moved).toEqual({
      total: 2,
      position: 1,
      hiddenUntil: null,
      correct: false,
    });
  });

  it("is done after the last card, and restarts from the first", () => {
    const done = run(startCopyArea(2), key(0, true), next, key(1, true), next);
    expect(isDone(done)).toBe(true);
    expect(run(done, key(2))).toBe(done);
    expect(run(done, { type: "restart" })).toEqual(startCopyArea(2));
  });
});
