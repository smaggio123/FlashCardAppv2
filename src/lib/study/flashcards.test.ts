import { describe, expect, it } from "vitest";
import {
  type DeckAction,
  type DeckState,
  atStart,
  cardsMarked,
  deckActionForKey,
  deckReducer,
  parseDeck,
  roundOrder,
  startDeck,
} from "./flashcards";

const run = (state: DeckState, ...actions: DeckAction[]) =>
  actions.reduce(deckReducer, state);
const flip: DeckAction = { type: "flip" };
const next: DeckAction = { type: "next" };
const previous: DeckAction = { type: "previous" };
const known: DeckAction = { type: "mark", mark: "known" };
const missed: DeckAction = { type: "mark", mark: "missed" };

describe("deckReducer", () => {
  it("starts on the first card, term side up, nothing marked", () => {
    expect(startDeck(3)).toMatchObject({
      order: [0, 1, 2],
      position: 0,
      flipped: false,
      revealed: false,
      marks: {},
      done: false,
    });
  });

  it("flips back and forth, and remembers the card was turned", () => {
    expect(run(startDeck(3), flip).flipped).toBe(true);
    const back = run(startDeck(3), flip, flip);
    expect(back).toMatchObject({ flipped: false, revealed: true });
  });

  it("moves between cards, each unturned, and stops at either end", () => {
    expect(run(startDeck(3), flip, next)).toMatchObject({
      position: 1,
      flipped: false,
      revealed: false,
    });
    expect(run(startDeck(3), previous).position).toBe(0);
    expect(run(startDeck(3), next, next, next).position).toBe(2);
  });

  it("marks cards, showing the results after the last", () => {
    const done = run(startDeck(3), known, missed, known);
    expect(done.done).toBe(true);
    expect(cardsMarked(done, "known")).toEqual([0, 2]);
    expect(cardsMarked(done, "missed")).toEqual([1]);
    expect(run(done, flip, next, missed)).toBe(done);
  });

  it("can finish with cards unmarked", () => {
    const done = run(startDeck(3), next, missed, { type: "finish" });
    expect(done.done).toBe(true);
    expect(cardsMarked(done, undefined)).toEqual([0, 2]);
  });

  it("plays a round of just some cards", () => {
    const done = run(startDeck(3), known, missed, known);
    const again = run(done, { type: "start", order: [1] });
    expect(again).toMatchObject({ order: [1], marks: {}, done: false });
    expect(run(again, known).done).toBe(true);
    expect(run(done, { type: "start", order: [] })).toBe(done);
  });

  it("keeps the shuffle and side choices for later rounds", () => {
    const state = run(
      startDeck(3),
      { type: "setDefinitionFirst", definitionFirst: true, order: [0, 1, 2] },
      { type: "setShuffled", shuffled: true, order: [2, 0, 1] },
      known,
      { type: "start", order: [1, 0] },
    );
    expect(state).toMatchObject({ shuffled: true, definitionFirst: true });
  });

  it("starts the round again when shuffling", () => {
    const marked = run(startDeck(3), known);
    expect(
      run(marked, { type: "setShuffled", shuffled: true, order: [2, 1, 0] }),
    ).toMatchObject({ position: 0, marks: {} });
  });

  it("starts over with every card when changing sides", () => {
    const secondRound = run(startDeck(3), known, missed, known, {
      type: "start",
      order: [1],
    });
    expect(
      run(secondRound, {
        type: "setDefinitionFirst",
        definitionFirst: true,
        order: [0, 1, 2],
      }),
    ).toMatchObject({ order: [0, 1, 2], marks: {}, definitionFirst: true });
  });

  it("is at the start only when starting over would lose nothing", () => {
    expect(atStart(startDeck(3))).toBe(true);
    expect(atStart(run(startDeck(3), flip))).toBe(true);
    expect(atStart(run(startDeck(3), next))).toBe(false);
    expect(atStart(run(startDeck(3), known, previous))).toBe(false);
    expect(atStart(run(startDeck(3), { type: "start", order: [1] }))).toBe(
      false,
    );
    expect(atStart(run(startDeck(1), { type: "finish" }))).toBe(false);
  });

  it("does nothing with an empty deck", () => {
    const empty = startDeck(0);
    for (const action of [flip, next, previous, known]) {
      expect(deckReducer(empty, action)).toBe(empty);
    }
  });
});

describe("roundOrder", () => {
  it("is the set's order unless shuffled", () => {
    expect(roundOrder([2, 0, 1], false)).toEqual([0, 1, 2]);
    expect(roundOrder([0, 1, 2], true, () => 0)).toEqual([1, 2, 0]);
  });
});

describe("parseDeck", () => {
  it("reads back a saved round", () => {
    const state = run(startDeck(3), known, flip);
    expect(parseDeck(JSON.stringify(state), 3)).toEqual(state);
  });

  it("rejects anything that doesn't fit the set", () => {
    const state = JSON.stringify(startDeck(3));
    for (const text of [null, "", "{", "null", "{}", state.slice(1)]) {
      expect(parseDeck(text, 3)).toBeNull();
    }
    expect(parseDeck(state, 2)).toBeNull();
    expect(
      parseDeck(JSON.stringify({ ...startDeck(3), position: 3 }), 3),
    ).toBeNull();
  });
});

describe("deckActionForKey", () => {
  it("maps left/right to moving and Space/Enter to flipping", () => {
    expect(deckActionForKey("ArrowRight")).toEqual(next);
    expect(deckActionForKey("ArrowLeft")).toEqual(previous);
    for (const key of [" ", "Enter"]) {
      expect(deckActionForKey(key)).toEqual(flip);
    }
  });

  it("ignores other keys, including up and down", () => {
    for (const key of ["a", "Escape", "Tab", "ArrowUp", "ArrowDown"]) {
      expect(deckActionForKey(key)).toBeNull();
    }
  });
});
