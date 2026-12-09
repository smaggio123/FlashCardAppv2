import { normalizeAnswer } from "./answers";

/**
 * Matching mode: a round shows some terms and their definitions, each
 * column shuffled. Click a term, then a definition (or the other way
 * round). A correct pair is matched and fades out. A wrong pair deselects
 * the term and keeps the definition selected, so another term can be
 * tried against it. When every pair in the round is matched, the game
 * moves on to the next round; when no pairs are left, it's finished.
 *
 * Settings choose which pairs are included and how many go in a round.
 * They apply from the next round: each round is picked, when it starts,
 * from the included pairs not yet matched. The shuffled orders are fixed
 * up front (`shuffleOrders` takes the random source), so the reducer
 * itself stays pure.
 *
 * Cards are referred to by index.
 */
export const PAIRS_PER_ROUND = 6;
export const MIN_PER_ROUND = 2;
export const MAX_PER_ROUND = 12;

export type Side = "term" | "definition";

export type MatchingRound = {
  /** Card indexes in the order their terms are shown. */
  terms: number[];
  /** The same cards, in the order their definitions are shown. */
  definitions: number[];
};

/** Two shuffles of every card: the order terms come up, and definitions. */
export type Shuffle = { terms: number[]; definitions: number[] };

export type MatchingSettings = {
  /** Pairs in a round, at most (rounds are evened out below this). */
  perRound: number;
  /** Per card: whether it's included. */
  included: boolean[];
};

export type MatchingState = MatchingSettings & {
  /**
   * Per card, a key shared by cards with the same term and definition, so
   * exact duplicates count as each other's match.
   */
  keys: number[];
  /** Cards in the order they're picked for rounds. */
  termOrder: number[];
  /** Per card, its place in the definitions column's shuffle. */
  definitionRank: number[];
  /** Cards matched in earlier rounds. */
  done: number[];
  /** The round being played; null once finished. */
  current: MatchingRound | null;
  /** 1 for the first round, counting up. */
  roundNumber: number;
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
  /** Settings: they apply from the next round. */
  | { type: "setPerRound"; perRound: number }
  | { type: "toggleCard"; card: number }
  | { type: "includeAll" }
  /** A new game with new shuffles, keeping the settings. */
  | { type: "restart"; shuffle: Shuffle };

/** Keys for `MatchingState.keys`: equal for cards with the same text. */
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

export function shuffleOrders(total: number, random: () => number): Shuffle {
  const cards = Array.from({ length: total }, (_, i) => i);
  return { terms: shuffle(cards, random), definitions: shuffle(cards, random) };
}

/** A whole number of pairs per round, within the limits. */
export function clampPerRound(perRound: number) {
  if (!Number.isFinite(perRound)) return PAIRS_PER_ROUND;
  return Math.min(Math.max(Math.round(perRound), MIN_PER_ROUND), MAX_PER_ROUND);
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

export function startMatching(
  keys: number[],
  shuffle: Shuffle,
  settings: { perRound?: number; included?: boolean[] } = {},
): MatchingState {
  const definitionRank: number[] = [];
  shuffle.definitions.forEach((card, place) => {
    definitionRank[card] = place;
  });
  const state: MatchingState = {
    perRound: clampPerRound(settings.perRound ?? PAIRS_PER_ROUND),
    included: settings.included ?? keys.map(() => true),
    keys,
    termOrder: shuffle.terms,
    definitionRank,
    done: [],
    current: null,
    roundNumber: 1,
    matchedTerms: [],
    matchedDefinitions: [],
    selectedTerm: null,
    selectedDefinition: null,
    wrong: null,
    mistakes: 0,
  };
  return { ...state, current: pickRound(state) };
}

/** Included cards not yet matched, in the order rounds pick them. */
function pool(state: MatchingState, besides: number[] = []) {
  return state.termOrder.filter(
    (card) =>
      state.included[card] &&
      !state.done.includes(card) &&
      !besides.includes(card),
  );
}

/** The next round from the pool, or null if it's empty. */
function pickRound(state: MatchingState): MatchingRound | null {
  const cards = pool(state);
  if (cards.length === 0) return null;
  const terms = cards.slice(0, roundSizes(cards.length, state.perRound)[0]);
  const definitions = [...terms].sort(
    (a, b) => state.definitionRank[a] - state.definitionRank[b],
  );
  return { terms, definitions };
}

/**
 * How many rounds the game has under the current settings: those played,
 * this one, and the ones the rest of the pool makes.
 */
export function roundsTotal(state: MatchingState) {
  if (!state.current) return state.roundNumber - 1;
  const rest = pool(state, state.current.terms).length;
  return state.roundNumber + roundSizes(rest, state.perRound).length;
}

/** How many pairs the next round will have, under the current settings. */
export function nextRoundSize(state: MatchingState) {
  const rest = state.current ? pool(state, state.current.terms) : pool(state);
  return roundSizes(rest.length, state.perRound)[0] ?? 0;
}

export function includedCount(state: MatchingState) {
  return state.included.filter(Boolean).length;
}

export function isRoundComplete(state: MatchingState) {
  return (
    state.current !== null &&
    state.matchedTerms.length === state.current.terms.length
  );
}

export function isFinished(state: MatchingState) {
  return state.current === null;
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
    case "nextRound": {
      if (!state.current || !isRoundComplete(state)) return state;
      const done = [...state.done, ...state.current.terms];
      const next = { ...state, done };
      return {
        ...next,
        current: pickRound(next),
        roundNumber: state.roundNumber + 1,
        matchedTerms: [],
        matchedDefinitions: [],
        selectedTerm: null,
        selectedDefinition: null,
        wrong: null,
      };
    }
    case "setPerRound": {
      const perRound = clampPerRound(action.perRound);
      return perRound === state.perRound ? state : { ...state, perRound };
    }
    case "toggleCard": {
      if (action.card < 0 || action.card >= state.included.length) {
        return state;
      }
      // At least one pair stays included.
      if (state.included[action.card] && includedCount(state) === 1) {
        return state;
      }
      const included = [...state.included];
      included[action.card] = !included[action.card];
      return { ...state, included };
    }
    case "includeAll":
      return state.included.every(Boolean)
        ? state
        : { ...state, included: state.included.map(() => true) };
    case "restart":
      return startMatching(state.keys, action.shuffle, state);
  }
}

function select(state: MatchingState, side: Side, card: number) {
  const round = state.current;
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

  if (state.keys[term] === state.keys[definition]) {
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

/**
 * A one-round game for a Test question: just these cards, with their
 * definitions in this order. It's the same game as Matching mode, so it
 * plays and counts mistakes identically; the question is done when
 * `isRoundComplete` and its score is `mistakes`.
 */
export function matchingForQuestion(
  keys: number[],
  cards: number[],
  definitions: number[],
): MatchingState {
  const rest = keys.map((_, i) => i).filter((i) => !cards.includes(i));
  return startMatching(
    keys,
    { terms: [...cards, ...rest], definitions: [...definitions, ...rest] },
    {
      perRound: cards.length,
      included: keys.map((_, i) => cards.includes(i)),
    },
  );
}
