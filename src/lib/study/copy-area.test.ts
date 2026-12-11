import { describe, expect, it } from "vitest";
import {
  type CopyAreaAction,
  type CopyAreaState,
  DEFAULT_SECONDS,
  MAX_SECONDS,
  MIN_SECONDS,
  PAUSE_MS,
  copyAreaReducer,
  isDefinitionShown,
  isDone,
  msUntilShown,
  secondsLeft,
  parseSeconds,
  startCopyArea,
} from "./copy-area";

/** From a keystroke to the answer showing again: the pause, then the count. */
const HIDE_MS = PAUSE_MS + DEFAULT_SECONDS * 1000;

const key = (now: number, correct = false): CopyAreaAction => ({
  type: "type",
  correct,
  now,
});
const expire = (now: number): CopyAreaAction => ({ type: "expire", now });
const show: CopyAreaAction = { type: "show" };
const next: CopyAreaAction = { type: "next" };

const run = (state: CopyAreaState, ...actions: CopyAreaAction[]) =>
  actions.reduce(copyAreaReducer, state);

describe("copyAreaReducer timer", () => {
  it("shows the definition until the user types", () => {
    const state = startCopyArea(2);
    expect(isDefinitionShown(state)).toBe(true);
    expect(msUntilShown(state, 0)).toBeNull();
  });

  it("hides the definition on a keystroke and starts the countdown", () => {
    const state = run(startCopyArea(2), key(1000));
    expect(isDefinitionShown(state)).toBe(false);
    expect(msUntilShown(state, 1000)).toBe(HIDE_MS);
    expect(msUntilShown(state, 1500)).toBe(HIDE_MS - 500);
  });

  it("resets the countdown on each keystroke", () => {
    const state = run(startCopyArea(2), key(1000), key(2000));
    expect(state.hiddenUntil).toBe(2000 + HIDE_MS);
    // The first keystroke's deadline passing doesn't show the definition.
    const later = run(state, expire(1000 + HIDE_MS));
    expect(later).toBe(state);
    expect(isDefinitionShown(later)).toBe(false);
  });

  it("shows the definition again when the countdown runs out", () => {
    const hidden = run(startCopyArea(2), key(1000));
    expect(run(hidden, expire(1000 + HIDE_MS - 1))).toBe(hidden);
    const shown = run(hidden, expire(1000 + HIDE_MS));
    expect(isDefinitionShown(shown)).toBe(true);
    expect(msUntilShown(shown, 9000)).toBeNull();
    // Never negative, if the check comes late.
    expect(msUntilShown(hidden, 99999)).toBe(0);
  });

  it("hides it again on the next keystroke after it showed", () => {
    const state = run(startCopyArea(2), key(0), expire(HIDE_MS), key(9000));
    expect(isDefinitionShown(state)).toBe(false);
    expect(state.hiddenUntil).toBe(9000 + HIDE_MS);
  });

  it("Show brings the definition back straight away", () => {
    const shown = run(startCopyArea(2), key(0), show);
    expect(isDefinitionShown(shown)).toBe(true);
    expect(run(shown, show)).toBe(shown);
    expect(isDefinitionShown(run(shown, key(100)))).toBe(false);
  });
});

describe("secondsLeft", () => {
  it("counts down whole seconds, rounding up", () => {
    const state = run(startCopyArea(1), key(0));
    expect(secondsLeft(state, 0)).toBe(5);
    expect(secondsLeft(state, 1)).toBe(5);
    expect(secondsLeft(state, PAUSE_MS)).toBe(5);
    expect(secondsLeft(state, PAUSE_MS + 1000)).toBe(4);
    expect(secondsLeft(state, HIDE_MS - 1)).toBe(1);
    expect(secondsLeft(state, HIDE_MS)).toBe(0);
  });

  it("shows the full length while the definition is showing", () => {
    expect(secondsLeft(startCopyArea(1), 1234)).toBe(DEFAULT_SECONDS);
  });
});

describe("copyAreaReducer correct answers", () => {
  it("shows the definition and stops the countdown on a match", () => {
    const state = run(startCopyArea(2), key(0), key(100, true));
    expect(state.correct).toBe(true);
    expect(isDefinitionShown(state)).toBe(true);
    expect(msUntilShown(state, 200)).toBeNull();
  });

  it("breaking the match hides it again", () => {
    const state = run(startCopyArea(2), key(0, true), key(100));
    expect(state.correct).toBe(false);
    expect(state.hiddenUntil).toBe(100 + HIDE_MS);
  });

  it("submits only a match", () => {
    const typing = run(startCopyArea(2), key(0));
    expect(run(typing, next)).toBe(typing);
    const moved = run(typing, key(100, true), next);
    expect(moved).toEqual({
      total: 2,
      position: 1,
      hiddenUntil: null,
      correct: false,
      seconds: DEFAULT_SECONDS,
    });
  });

  it("is done after the last card, and restarts from the first", () => {
    const done = run(startCopyArea(2), key(0, true), next, key(1, true), next);
    expect(isDone(done)).toBe(true);
    expect(run(done, key(2))).toBe(done);
    expect(run(done, { type: "restart" })).toEqual(startCopyArea(2));
  });
});

describe("countdown length", () => {
  it("starts at the default, or a given length", () => {
    expect(startCopyArea(2).seconds).toBe(DEFAULT_SECONDS);
    expect(startCopyArea(2, 12).seconds).toBe(12);
  });

  it("stops a running countdown, and uses the new length from the next keystroke", () => {
    const hidden = run(startCopyArea(2), key(0));
    const changed = run(hidden, { type: "setSeconds", seconds: 10 });
    expect(isDefinitionShown(changed)).toBe(true);
    expect(secondsLeft(changed, 500)).toBe(10);
    const typed = run(changed, key(1000));
    expect(typed.hiddenUntil).toBe(11000 + PAUSE_MS);
    expect(secondsLeft(typed, 1000)).toBe(10);
    // Saving the same length also stops it; with nothing running, it's a no-op.
    const same = run(hidden, { type: "setSeconds", seconds: DEFAULT_SECONDS });
    expect(isDefinitionShown(same)).toBe(true);
    expect(run(same, { type: "setSeconds", seconds: DEFAULT_SECONDS })).toBe(
      same,
    );
  });

  it("keeps the length within the limits, in whole seconds", () => {
    const set = (seconds: number) =>
      run(startCopyArea(1), { type: "setSeconds", seconds }).seconds;
    expect(set(0)).toBe(MIN_SECONDS);
    expect(set(-3)).toBe(MIN_SECONDS);
    expect(set(999)).toBe(MAX_SECONDS);
    expect(set(7.6)).toBe(8);
    expect(set(Number.NaN)).toBe(DEFAULT_SECONDS);
  });

  it("keeps the length when starting over", () => {
    const state = run(
      startCopyArea(1),
      { type: "setSeconds", seconds: 9 },
      key(0, true),
      next,
      { type: "restart" },
    );
    expect(state).toEqual(startCopyArea(1, 9));
  });
});

describe("parseSeconds", () => {
  it("reads a number, clamped and rounded", () => {
    expect(parseSeconds("8")).toBe(8);
    expect(parseSeconds(" 2.4 ")).toBe(2);
    expect(parseSeconds("0")).toBe(MIN_SECONDS);
    expect(parseSeconds("500")).toBe(MAX_SECONDS);
  });

  it("is null for anything that isn't a number", () => {
    expect(parseSeconds(null)).toBeNull();
    expect(parseSeconds("")).toBeNull();
    expect(parseSeconds("  ")).toBeNull();
    expect(parseSeconds("ten")).toBeNull();
  });
});

describe("the pause before the countdown", () => {
  it("holds at the full length for a second after a keystroke", () => {
    const state = run(startCopyArea(2, 3), key(0));
    expect(secondsLeft(state, 0)).toBe(3);
    expect(secondsLeft(state, PAUSE_MS - 1)).toBe(3);
    expect(secondsLeft(state, PAUSE_MS + 1)).toBe(3);
    expect(secondsLeft(state, PAUSE_MS + 1000)).toBe(2);
    expect(msUntilShown(state, 0)).toBe(PAUSE_MS + 3000);
  });

  it("starts again on each keystroke", () => {
    const state = run(startCopyArea(2, 3), key(0), key(2500));
    expect(secondsLeft(state, 3000)).toBe(3);
    expect(run(state, expire(2500 + PAUSE_MS + 2999))).toBe(state);
    expect(isDefinitionShown(run(state, expire(2500 + PAUSE_MS + 3000)))).toBe(
      true,
    );
  });
});
