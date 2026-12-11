import { describe, expect, it } from "vitest";
import { currentCard } from "./learn";
import {
  type WrittenAction,
  type WrittenState,
  hintText,
  maxHints,
  promptSide,
  startWritten,
  writtenReducer,
} from "./written";

const hint: WrittenAction = { type: "hint", max: 3 };
const right: WrittenAction = { type: "check", correct: true };
const wrong: WrittenAction = { type: "check", correct: false };
const next: WrittenAction = { type: "continue" };
const copied: WrittenAction = { type: "copy", matches: true };
const miscopied: WrittenAction = { type: "copy", matches: false };

const run = (state: WrittenState, ...actions: WrittenAction[]) =>
  actions.reduce(writtenReducer, state);

describe("writtenReducer", () => {
  it("starts a round of every card with no hints", () => {
    const state = startWritten(3);
    expect(state.round).toEqual([0, 1, 2]);
    expect(state.hints).toBe(0);
  });

  it("adds one hint at a time, up to the maximum", () => {
    expect(run(startWritten(2), hint).hints).toBe(1);
    expect(run(startWritten(2), hint, hint, hint, hint).hints).toBe(3);
    expect(run(startWritten(2), { type: "hint", max: 0 }).hints).toBe(0);
  });

  it("only gives hints while answering", () => {
    const answered = run(startWritten(2), right);
    expect(run(answered, hint)).toBe(answered);
    const missed = run(startWritten(2), wrong);
    expect(run(missed, hint)).toBe(missed);
  });

  it("keeps the hints until the card changes", () => {
    const hinted = run(startWritten(3), hint, hint);
    expect(run(hinted, wrong).hints).toBe(2);
    expect(run(hinted, wrong, miscopied).hints).toBe(2);
    const moved = run(hinted, wrong, copied);
    expect(currentCard(moved)).toBe(1);
    expect(moved.hints).toBe(0);
    expect(run(startWritten(3), hint, right, next).hints).toBe(0);
  });

  it("needs a matching copy after a miss, as in Learn", () => {
    const missed = run(startWritten(2), wrong);
    expect(run(missed, next)).toBe(missed);
    expect(run(missed, miscopied)).toBe(missed);
    expect(currentCard(run(missed, copied))).toBe(1);
  });

  it("starts practice and new rounds with no hints", () => {
    const done = run(startWritten(1), hint, wrong, copied);
    expect(done.missed).toEqual([0]);
    const practice = run(done, { type: "practiceMissed" });
    expect(practice.round).toEqual([0]);
    expect(practice.hints).toBe(0);
    expect(run(startWritten(2), hint, { type: "restart" })).toEqual(
      startWritten(2),
    );
  });
});

/** The hint after each press of the button, to the last one. */
const steps = (answer: string) =>
  Array.from({ length: maxHints(answer) }, (_, i) => hintText(answer, i + 1));

describe("hints", () => {
  it("hide every letter before the first one", () => {
    expect(hintText("bonjour", 0)).toBe("_______");
    expect(hintText("Le chat!", 0)).toBe("__ ____!");
  });

  it("show a single word two letters at a time, up to about 60%", () => {
    expect(steps("bonjour")).toEqual(["bo_____", "bonj___"]);
    expect(steps("extraordinary")).toEqual([
      "ex___________",
      "extr_________",
      "extrao_______",
      "extraord_____",
    ]);
    // The last step stops at the cap.
    expect(steps("merci")).toEqual(["me___", "mer__"]);
  });

  it("show several words a quarter at a time", () => {
    expect(steps("the cat sat down")).toEqual([
      "the ___ ___ ____",
      "the cat ___ ____",
    ]);
    expect(steps("one two three four five six seven eight")).toEqual([
      "one two _____ ____ ____ ___ _____ _____",
      "one two three four ____ ___ _____ _____",
      "one two three four five ___ _____ _____",
    ]);
  });

  it("show at most three words at a time", () => {
    const answer = Array(20).fill("a").join(" ");
    const shown = steps(answer).map((text) => text.split("a").length - 1);
    expect(shown).toEqual([3, 6, 9, 12]);
  });

  it("always show spaces and punctuation, and tidy whitespace", () => {
    expect(hintText("s'il vous plaît", 1)).toBe("s'il ____ _____");
    expect(hintText("1-2,   go!", 1)).toBe("1-2, __!");
    expect(hintText("  a   b\nc ", 1)).toBe("a _ _");
  });

  it("give none for one letter, or none", () => {
    expect(maxHints("a")).toBe(0);
    expect(maxHints("?!")).toBe(0);
  });

  it("never reveal the whole answer", () => {
    for (const answer of ["on", "bonjour", "Le chat", "été", "a b c"]) {
      expect(hintText(answer, maxHints(answer))).toContain("_");
    }
  });
});

describe("promptSide", () => {
  it("shows the other side", () => {
    expect(promptSide("term")).toBe("definition");
    expect(promptSide("definition")).toBe("term");
  });
});
