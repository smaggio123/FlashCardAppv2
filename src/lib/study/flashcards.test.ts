import { describe, expect, it } from "vitest";
import {
  type DeckAction,
  type DeckState,
  deckActionForKey,
  deckReducer,
  startDeck,
} from "./flashcards";

const run = (state: DeckState, ...actions: DeckAction["type"][]) =>
  actions.reduce((s, type) => deckReducer(s, { type } as DeckAction), state);

describe("deckReducer", () => {
  it("starts on the first card, term side up", () => {
    expect(startDeck(3)).toEqual({ count: 3, index: 0, flipped: false });
  });

  it("flips back and forth", () => {
    expect(run(startDeck(3), "flip").flipped).toBe(true);
    expect(run(startDeck(3), "flip", "flip").flipped).toBe(false);
  });

  it("moves between cards, showing each new card's term", () => {
    const state = run(startDeck(3), "flip", "next");
    expect(state).toMatchObject({ index: 1, flipped: false });
    expect(run(state, "flip", "previous")).toMatchObject({
      index: 0,
      flipped: false,
    });
  });

  it("stops at either end, keeping the current side", () => {
    const first = run(startDeck(3), "flip", "previous");
    expect(first).toMatchObject({ index: 0, flipped: true });
    const last = run(startDeck(3), "next", "next", "flip", "next");
    expect(last).toMatchObject({ index: 2, flipped: true });
  });

  it("restarts from the first card", () => {
    expect(run(startDeck(3), "next", "next", "flip", "restart")).toEqual(
      startDeck(3),
    );
  });

  it("does nothing with an empty deck", () => {
    const empty = startDeck(0);
    for (const type of ["flip", "next", "previous", "restart"] as const) {
      expect(deckReducer(empty, { type })).toBe(empty);
    }
  });
});

describe("deckActionForKey", () => {
  it("maps arrows to moving and Space/Enter/up/down to flipping", () => {
    expect(deckActionForKey("ArrowRight")).toEqual({ type: "next" });
    expect(deckActionForKey("ArrowLeft")).toEqual({ type: "previous" });
    for (const key of [" ", "Enter", "ArrowUp", "ArrowDown"]) {
      expect(deckActionForKey(key)).toEqual({ type: "flip" });
    }
  });

  it("ignores other keys", () => {
    for (const key of ["a", "Escape", "Tab", "Spacebar", "Shift"]) {
      expect(deckActionForKey(key)).toBeNull();
    }
  });
});
