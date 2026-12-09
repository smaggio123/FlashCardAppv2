import { describe, expect, it } from "vitest";
import {
  type MatchingAction,
  type MatchingPlan,
  type MatchingState,
  currentRound,
  isFinished,
  isRoundComplete,
  matchingReducer,
  pairKeys,
  planMatching,
  roundSizes,
  shuffle,
  startMatching,
} from "./matching";

/** A fixed plan: round 0 has cards 0–2, round 1 has cards 3–4. */
const plan: MatchingPlan = {
  rounds: [
    { terms: [0, 1, 2], definitions: [2, 0, 1] },
    { terms: [3, 4], definitions: [4, 3] },
  ],
  keys: [0, 1, 2, 3, 4],
};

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

const run = (state: MatchingState, ...actions: MatchingAction[]) =>
  actions.reduce(matchingReducer, state);
const start = () => startMatching(plan);

/** A seeded random source, so shuffles are repeatable. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return seed / 2 ** 31;
  };
}

describe("matchingReducer selecting", () => {
  it("selects a term, and switches to another", () => {
    expect(run(start(), term(1)).selectedTerm).toBe(1);
    expect(run(start(), term(1), term(2)).selectedTerm).toBe(2);
  });

  it("deselects on a second click", () => {
    expect(run(start(), term(1), term(1)).selectedTerm).toBeNull();
    expect(run(start(), def(1), def(1)).selectedDefinition).toBeNull();
  });

  it("ignores cards that aren't in this round", () => {
    const state = start();
    expect(run(state, term(3))).toBe(state);
    expect(run(state, def(4))).toBe(state);
  });
});

describe("matchingReducer pairs", () => {
  it("matches a correct pair, term first or definition first", () => {
    for (const state of [
      run(start(), term(1), def(1)),
      run(start(), def(1), term(1)),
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
      run(start(), term(0), def(1)),
      run(start(), def(1), term(0)),
    ]) {
      expect(state.selectedTerm).toBeNull();
      expect(state.selectedDefinition).toBe(1);
      expect(state.wrong).toEqual({ term: 0, definition: 1 });
      expect(state.mistakes).toBe(1);
      expect(state.matchedTerms).toEqual([]);
    }
  });

  it("after a wrong pair, the next term is tried against the same definition", () => {
    const state = run(start(), term(0), def(1), term(1));
    expect(state.matchedTerms).toEqual([1]);
    expect(state.matchedDefinitions).toEqual([1]);
    expect(state.wrong).toBeNull();
  });

  it("clears the wrong flash on request or on the next click", () => {
    const wrong = run(start(), term(0), def(1));
    expect(run(wrong, { type: "clearWrong" }).wrong).toBeNull();
    expect(run(wrong, { type: "clearWrong" }).selectedDefinition).toBe(1);
    expect(run(wrong, def(1)).wrong).toBeNull();
    const cleared = run(wrong, { type: "clearWrong" });
    expect(run(cleared, { type: "clearWrong" })).toBe(cleared);
  });

  it("ignores matched cards", () => {
    const state = run(start(), term(1), def(1));
    expect(run(state, term(1))).toBe(state);
    expect(run(state, def(1))).toBe(state);
  });

  it("counts exact duplicates as each other's match", () => {
    const duplicates = startMatching({
      rounds: [{ terms: [0, 1], definitions: [1, 0] }],
      keys: [0, 0],
    });
    const state = run(duplicates, term(0), def(1), term(1), def(0));
    expect(state.mistakes).toBe(0);
    expect(isRoundComplete(state)).toBe(true);
  });
});

describe("matchingReducer rounds", () => {
  const roundOne = [term(0), def(0), term(1), def(1), term(2), def(2)];

  it("is complete once every pair is matched, and only then advances", () => {
    const partway = run(start(), term(0), def(0));
    expect(isRoundComplete(partway)).toBe(false);
    expect(run(partway, nextRound)).toBe(partway);

    const done = run(start(), ...roundOne);
    expect(isRoundComplete(done)).toBe(true);
    // Nothing more to select until the next round.
    expect(run(done, term(3))).toBe(done);
    const next = run(done, nextRound);
    expect(next.round).toBe(1);
    expect(currentRound(next)).toBe(plan.rounds[1]);
    expect(next.matchedTerms).toEqual([]);
  });

  it("finishes after the last round, keeping the mistake count", () => {
    const state = run(
      start(),
      term(0),
      def(1), // wrong
      def(1), // deselect the definition
      ...roundOne,
      nextRound,
      term(3),
      def(3),
      term(4),
      def(4),
    );
    expect(isFinished(state)).toBe(false);
    const finished = run(state, nextRound);
    expect(isFinished(finished)).toBe(true);
    expect(finished.mistakes).toBe(1);
    expect(run(finished, term(0))).toBe(finished);
  });

  it("restarts with a new plan", () => {
    const state = run(start(), ...roundOne, nextRound, term(3));
    expect(run(state, { type: "restart", plan })).toEqual(start());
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

  it("uses every card exactly once, with matching columns per round", () => {
    const result = planMatching(
      Array.from({ length: 13 }, (_, i) => i),
      6,
      seeded(1),
    );
    expect(result.rounds.map((round) => round.terms.length)).toEqual([5, 4, 4]);
    const all = result.rounds.flatMap((round) => round.terms);
    expect([...all].sort((a, b) => a - b)).toEqual(
      Array.from({ length: 13 }, (_, i) => i),
    );
    for (const round of result.rounds) {
      expect([...round.definitions].sort()).toEqual([...round.terms].sort());
    }
  });

  it("shuffles with the given random source", () => {
    expect(shuffle([1, 2, 3, 4, 5], seeded(7))).toEqual(
      shuffle([1, 2, 3, 4, 5], seeded(7)),
    );
    // Fixed sources give fixed orders.
    expect(shuffle([1, 2, 3], () => 0)).toEqual([2, 3, 1]);
    expect(shuffle([1, 2, 3], () => 0.999)).toEqual([1, 2, 3]);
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
