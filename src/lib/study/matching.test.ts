import { describe, expect, it } from "vitest";
import {
  MAX_PER_ROUND,
  MIN_PER_ROUND,
  PAIRS_PER_ROUND,
  type MatchingAction,
  type MatchingState,
  type Shuffle,
  includedCount,
  isFinished,
  isRoundComplete,
  matchingReducer,
  nextRoundSize,
  pairKeys,
  roundSizes,
  roundsTotal,
  shuffle,
  shuffleOrders,
  startMatching,
} from "./matching";

const term = (card: number): MatchingAction => ({
  type: "select",
  side: "term",
  card,
});
const def = (card: number): MatchingAction => ({
  type: "select",
  side: "definition",
  card,
});
const nextRound: MatchingAction = { type: "nextRound" };
const perRound = (n: number): MatchingAction => ({
  type: "setPerRound",
  perRound: n,
});
const toggle = (card: number): MatchingAction => ({ type: "toggleCard", card });

const run = (state: MatchingState, ...actions: MatchingAction[]) =>
  actions.reduce(matchingReducer, state);

/** Cards 0..n-1; terms picked in order, definitions in a fixed shuffle. */
function game(total: number, perRoundSize: number, definitions?: number[]) {
  const cards = Array.from({ length: total }, (_, i) => i);
  const shuffled: Shuffle = {
    terms: cards,
    definitions: definitions ?? [...cards].reverse(),
  };
  return startMatching(cards, shuffled, { perRound: perRoundSize });
}

/** Match every pair of the current round, in order. */
function clearRound(state: MatchingState) {
  return run(state, ...state.current!.terms.flatMap((c) => [term(c), def(c)]));
}

/** A seeded random source, so shuffles are repeatable. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return seed / 2 ** 31;
  };
}

describe("starting", () => {
  it("picks the first round, with the definitions in their own order", () => {
    // 5 cards at 3 per round: rounds of 3 and 2. Definition places:
    // card 2 first, then 0, then 1.
    const state = game(5, 3, [2, 0, 1, 3, 4]);
    expect(state.current).toEqual({
      terms: [0, 1, 2],
      definitions: [2, 0, 1],
    });
    expect(state.roundNumber).toBe(1);
    expect(roundsTotal(state)).toBe(2);
  });

  it("uses the default size, and keeps it within the limits", () => {
    const keys = Array.from({ length: 20 }, (_, i) => i);
    const shuffled = shuffleOrders(20, seeded(1));
    expect(startMatching(keys, shuffled).perRound).toBe(PAIRS_PER_ROUND);
    expect(startMatching(keys, shuffled, { perRound: 1 }).perRound).toBe(
      MIN_PER_ROUND,
    );
    expect(startMatching(keys, shuffled, { perRound: 99 }).perRound).toBe(
      MAX_PER_ROUND,
    );
  });
});

describe("selecting", () => {
  it("selects a term, and switches to another", () => {
    expect(run(game(5, 3), term(1)).selectedTerm).toBe(1);
    expect(run(game(5, 3), term(1), term(2)).selectedTerm).toBe(2);
  });

  it("deselects on a second click", () => {
    expect(run(game(5, 3), term(1), term(1)).selectedTerm).toBeNull();
    expect(run(game(5, 3), def(1), def(1)).selectedDefinition).toBeNull();
  });

  it("ignores cards that aren't in this round", () => {
    const state = game(5, 3);
    expect(run(state, term(3))).toBe(state);
    expect(run(state, def(4))).toBe(state);
  });
});

describe("pairs", () => {
  it("matches a correct pair, term first or definition first", () => {
    for (const state of [
      run(game(5, 3), term(1), def(1)),
      run(game(5, 3), def(1), term(1)),
    ]) {
      expect(state.matchedTerms).toEqual([1]);
      expect(state.matchedDefinitions).toEqual([1]);
      expect(state.selectedTerm).toBeNull();
      expect(state.selectedDefinition).toBeNull();
      expect(state.mistakes).toBe(0);
    }
  });

  it("a wrong pair deselects the term and keeps the definition selected", () => {
    for (const state of [
      run(game(5, 3), term(0), def(1)),
      run(game(5, 3), def(1), term(0)),
    ]) {
      expect(state.selectedTerm).toBeNull();
      expect(state.selectedDefinition).toBe(1);
      expect(state.wrong).toEqual({ term: 0, definition: 1 });
      expect(state.mistakes).toBe(1);
      expect(state.matchedTerms).toEqual([]);
    }
  });

  it("after a wrong pair, the next term is tried against the same definition", () => {
    const state = run(game(5, 3), term(0), def(1), term(1));
    expect(state.matchedTerms).toEqual([1]);
    expect(state.matchedDefinitions).toEqual([1]);
    expect(state.wrong).toBeNull();
  });

  it("clears the wrong flash on request or on the next click", () => {
    const wrong = run(game(5, 3), term(0), def(1));
    expect(run(wrong, { type: "clearWrong" }).wrong).toBeNull();
    expect(run(wrong, { type: "clearWrong" }).selectedDefinition).toBe(1);
    expect(run(wrong, def(1)).wrong).toBeNull();
    const cleared = run(wrong, { type: "clearWrong" });
    expect(run(cleared, { type: "clearWrong" })).toBe(cleared);
  });

  it("ignores matched cards", () => {
    const state = run(game(5, 3), term(1), def(1));
    expect(run(state, term(1))).toBe(state);
    expect(run(state, def(1))).toBe(state);
  });

  it("counts exact duplicates as each other's match", () => {
    const duplicates = startMatching([0, 0], {
      terms: [0, 1],
      definitions: [1, 0],
    });
    const state = run(duplicates, term(0), def(1), term(1), def(0));
    expect(state.mistakes).toBe(0);
    expect(isRoundComplete(state)).toBe(true);
  });
});

describe("rounds", () => {
  it("is complete once every pair is matched, and only then advances", () => {
    const partway = run(game(5, 3), term(0), def(0));
    expect(isRoundComplete(partway)).toBe(false);
    expect(run(partway, nextRound)).toBe(partway);

    const done = clearRound(game(5, 3));
    expect(isRoundComplete(done)).toBe(true);
    // Nothing more to select until the next round.
    expect(run(done, term(3))).toBe(done);
    const next = run(done, nextRound);
    expect(next.roundNumber).toBe(2);
    expect(next.current?.terms).toEqual([3, 4]);
    expect(next.matchedTerms).toEqual([]);
  });

  it("finishes when no pairs are left, keeping the mistake count", () => {
    const wrong = run(game(5, 3), term(0), def(1), def(1)); // then deselect
    expect(wrong.mistakes).toBe(1);
    const second = run(clearRound(wrong), nextRound);
    const last = run(clearRound(second), nextRound);
    expect(isFinished(last)).toBe(true);
    expect(last.mistakes).toBe(1);
    expect(last.done).toEqual([0, 1, 2, 3, 4]);
    expect(roundsTotal(last)).toBe(2);
    expect(run(last, term(0))).toBe(last);
  });

  it("restarts with new shuffles, keeping the settings", () => {
    const changed = run(
      clearRound(game(5, 3)),
      perRound(2),
      toggle(4),
      nextRound,
    );
    const again = run(changed, {
      type: "restart",
      shuffle: { terms: [4, 3, 2, 1, 0], definitions: [0, 1, 2, 3, 4] },
    });
    expect(again.perRound).toBe(2);
    expect(again.included).toEqual([true, true, true, true, false]);
    expect(again.done).toEqual([]);
    expect(again.mistakes).toBe(0);
    expect(again.roundNumber).toBe(1);
    // Term order is the new one, and the excluded card (4) is skipped.
    expect(again.current?.terms).toEqual([3, 2]);
  });
});

describe("settings", () => {
  it("setPerRound changes the size of the next round, not this one", () => {
    // 6 cards at 3 per round: this round is 0-2.
    const state = run(game(6, 3), perRound(2));
    expect(state.current?.terms).toEqual([0, 1, 2]);
    expect(state.perRound).toBe(2);
    // The other 3 cards, at most 2 a round, make 2 + 1; the next has 2.
    expect(nextRoundSize(state)).toBe(2);
    const next = run(clearRound(state), nextRound);
    expect(next.current?.terms).toEqual([3, 4]);
    expect(roundsTotal(next)).toBe(3);
  });

  it("a larger size takes more pairs next time", () => {
    const state = run(clearRound(game(10, 2)), perRound(6), nextRound);
    expect(state.current?.terms).toHaveLength(4); // 8 left: 4 + 4
    expect(state.perRound).toBe(6);
  });

  it("keeps the size within the limits, in whole pairs", () => {
    const size = (n: number) => run(game(5, 3), perRound(n)).perRound;
    expect(size(0)).toBe(MIN_PER_ROUND);
    expect(size(999)).toBe(MAX_PER_ROUND);
    expect(size(4.6)).toBe(5);
    expect(size(Number.NaN)).toBe(PAIRS_PER_ROUND);
    const state = game(5, 3);
    expect(run(state, perRound(3))).toBe(state);
  });

  it("an excluded pair is left out of the next round", () => {
    const state = run(clearRound(game(6, 3)), toggle(3), nextRound);
    expect(state.current?.terms).toEqual([4, 5]);
    // It comes back if included again before the round is picked.
    const back = run(clearRound(game(6, 3)), toggle(3), toggle(3), nextRound);
    expect(back.current?.terms).toEqual([3, 4, 5]);
  });

  it("excluding a pair doesn't change the round being played", () => {
    const state = run(game(6, 3), toggle(0));
    expect(state.current?.terms).toEqual([0, 1, 2]);
    expect(state.included[0]).toBe(false);
    expect(nextRoundSize(state)).toBe(3);
    expect(roundsTotal(state)).toBe(2);
  });

  it("finishes after this round if nothing is left to pick", () => {
    const state = run(game(6, 3), toggle(3), toggle(4), toggle(5));
    expect(roundsTotal(state)).toBe(1);
    expect(isFinished(run(clearRound(state), nextRound))).toBe(true);
  });

  it("always keeps one pair included", () => {
    const one = run(game(3, 3), toggle(0), toggle(1));
    expect(includedCount(one)).toBe(1);
    expect(run(one, toggle(2))).toBe(one);
    expect(includedCount(run(one, toggle(0)))).toBe(2);
    expect(run(one, toggle(99))).toBe(one);
  });

  it("includeAll brings every pair back", () => {
    const state = run(game(4, 3), toggle(1), toggle(2));
    expect(includedCount(run(state, { type: "includeAll" }))).toBe(4);
    const all = game(4, 3);
    expect(run(all, { type: "includeAll" })).toBe(all);
  });

  it("pairs matched in earlier rounds stay done when settings change", () => {
    const state = run(clearRound(game(6, 3)), toggle(0), toggle(0), nextRound);
    expect(state.current?.terms).toEqual([3, 4, 5]);
    expect(state.done).toEqual([0, 1, 2]);
  });
});

describe("planning", () => {
  it("splits pairs into rounds as evenly as possible", () => {
    expect(roundSizes(0, 6)).toEqual([]);
    expect(roundSizes(4, 6)).toEqual([4]);
    expect(roundSizes(6, 6)).toEqual([6]);
    expect(roundSizes(7, 6)).toEqual([4, 3]);
    expect(roundSizes(8, 6)).toEqual([4, 4]);
    expect(roundSizes(13, 6)).toEqual([5, 4, 4]);
  });

  it("plays every card exactly once across the rounds", () => {
    let state = startMatching(
      Array.from({ length: 13 }, (_, i) => i),
      shuffleOrders(13, seeded(1)),
    );
    const sizes: number[] = [];
    const seen: number[] = [];
    while (state.current) {
      sizes.push(state.current.terms.length);
      seen.push(...state.current.terms);
      expect([...state.current.definitions].sort((a, b) => a - b)).toEqual(
        [...state.current.terms].sort((a, b) => a - b),
      );
      state = run(clearRound(state), nextRound);
    }
    expect(sizes).toEqual([5, 4, 4]);
    expect(seen.sort((a, b) => a - b)).toEqual(
      Array.from({ length: 13 }, (_, i) => i),
    );
  });

  it("shuffles with the given random source", () => {
    expect(shuffle([1, 2, 3, 4, 5], seeded(7))).toEqual(
      shuffle([1, 2, 3, 4, 5], seeded(7)),
    );
    // Fixed sources give fixed orders.
    expect(shuffle([1, 2, 3], () => 0)).toEqual([2, 3, 1]);
    expect(shuffle([1, 2, 3], () => 0.999)).toEqual([1, 2, 3]);
    const orders = shuffleOrders(6, seeded(3));
    expect([...orders.terms].sort()).toEqual([0, 1, 2, 3, 4, 5]);
    expect([...orders.definitions].sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("gives cards with the same term and definition the same key", () => {
    expect(
      pairKeys([
        { term: "bank", definition: "river edge" },
        { term: "Bank ", definition: "river  edge" },
        { term: "bank", definition: "money place" },
      ]),
    ).toEqual([0, 0, 2]);
  });
});
