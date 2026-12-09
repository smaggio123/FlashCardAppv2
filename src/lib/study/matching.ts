import { normalizeAnswer } from "./answers";

/**
 * Matching mode: a round shows some terms and their definitions, each
 * column shuffled. Click a term, then a definition (or the other way
 * round). A correct pair is matched and fades out. A wrong pair deselects
 * the term and keeps the definition selected, so another term can be
 * tried against it. When every pair in the round is matched, the game
 * moves on to the next round; after the last, it's finished.
 *
 * Cards are referred to by index. Shuffling happens in `planMatching`,
 * which takes the random source, so the reducer itself stays pure.
 */
export const PAIRS_PER_ROUND = 6;

export type Side = "term" | "definition";

export type MatchingRound = {
  /** Card indexes in the order their terms are shown. */
  terms: number[];
  /** The same cards, in the order their definitions are shown. */
  definitions: number[];
};

export type MatchingPlan = {
  rounds: MatchingRound[];
  /**
   * Per card, a key shared by cards with the same term and definition, so
   * exact duplicates count as each other's match.
   */
  keys: number[];
};

export type MatchingState = {
  plan: MatchingPlan;
  /** Index into plan.rounds; equal to its length once finished. */
  round: number;
  /** Cards whose term / definition is matched this round. */
  matchedTerms: number[];
  matchedDefinitions: number[];
  selectedTerm: number | null;
  selectedDefinition: number | null;
  /** The last wrong pair, for a brief flash; cleared by `clearWrong`. */
  wrong: { term: number; definition: number } | null;
  /** Wrong pairs so far, over every round. */
  mistakes: number;
};

export type MatchingAction =
  | { type: "select"; side: Side; card: number }
  | { type: "clearWrong" }
  /** After a round is complete. */
  | { type: "nextRound" }
  /** A new game, e.g. reshuffled. */
  | { type: "restart"; plan: MatchingPlan };

/** Keys for `MatchingPlan.keys`: equal for cards with the same text. */
export function pairKeys(cards: { term: string; definition: string }[]) {
  const seen = new Map<string, number>();
  return cards.map((card, index) => {
    const text = JSON.stringify([
      normalizeAnswer(card.term),
      normalizeAnswer(card.definition),
    ]);
    if (!seen.has(text)) seen.set(text, index);
    return seen.get(text)!;
  });
}

/** A shuffled copy (Fisher–Yates), using `random` in [0, 1). */
export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Round sizes for `total` pairs, at most `perRound` each, as even as
 * possible: 8 pairs at 6 per round is 4 + 4, not 6 + 2.
 */
export function roundSizes(total: number, perRound: number) {
  if (total <= 0) return [];
  const count = Math.ceil(total / Math.max(1, perRound));
  const base = Math.floor(total / count);
  const extra = total % count;
  return Array.from({ length: count }, (_, i) => base + (i < extra ? 1 : 0));
}

/** Shuffles the cards into rounds, and each round's two columns. */
export function planMatching(
  keys: number[],
  perRound: number,
  random: () => number,
): MatchingPlan {
  const order = shuffle(
    keys.map((_, i) => i),
    random,
  );
  const rounds: MatchingRound[] = [];
  let start = 0;
  for (const size of roundSizes(keys.length, perRound)) {
    const cards = order.slice(start, start + size);
    start += size;
    rounds.push({ terms: cards, definitions: shuffle(cards, random) });
  }
  return { rounds, keys };
}

export function startMatching(plan: MatchingPlan): MatchingState {
  return {
    plan,
    round: 0,
    matchedTerms: [],
    matchedDefinitions: [],
    selectedTerm: null,
    selectedDefinition: null,
    wrong: null,
    mistakes: 0,
  };
}

export function currentRound(state: MatchingState): MatchingRound | undefined {
  return state.plan.rounds[state.round];
}

export function isRoundComplete(state: MatchingState) {
  const round = currentRound(state);
  return (
    round !== undefined && state.matchedTerms.length === round.terms.length
  );
}

export function isFinished(state: MatchingState) {
  return state.round >= state.plan.rounds.length;
}

export function matchingReducer(
  state: MatchingState,
  action: MatchingAction,
): MatchingState {
  switch (action.type) {
    case "select":
      return select(state, action.side, action.card);
    case "clearWrong":
      return state.wrong === null ? state : { ...state, wrong: null };
    case "nextRound":
      if (!isRoundComplete(state)) return state;
      return {
        ...state,
        round: state.round + 1,
        matchedTerms: [],
        matchedDefinitions: [],
        selectedTerm: null,
        selectedDefinition: null,
        wrong: null,
      };
    case "restart":
      return startMatching(action.plan);
  }
}

function select(state: MatchingState, side: Side, card: number) {
  const round = currentRound(state);
  const matched =
    side === "term" ? state.matchedTerms : state.matchedDefinitions;
  if (
    !round ||
    isRoundComplete(state) ||
    !round.terms.includes(card) ||
    matched.includes(card)
  ) {
    return state;
  }

  // Clicking the selected item again deselects it.
  const current =
    side === "term" ? state.selectedTerm : state.selectedDefinition;
  const picked = current === card ? null : card;
  const term = side === "term" ? picked : state.selectedTerm;
  const definition = side === "definition" ? picked : state.selectedDefinition;
  const next = {
    ...state,
    selectedTerm: term,
    selectedDefinition: definition,
    wrong: null,
  };
  if (term === null || definition === null) return next;

  if (state.plan.keys[term] === state.plan.keys[definition]) {
    return {
      ...next,
      matchedTerms: [...state.matchedTerms, term],
      matchedDefinitions: [...state.matchedDefinitions, definition],
      selectedTerm: null,
      selectedDefinition: null,
    };
  }
  // Wrong: the term is deselected, the definition stays selected.
  return {
    ...next,
    selectedTerm: null,
    wrong: { term, definition },
    mistakes: state.mistakes + 1,
  };
}
