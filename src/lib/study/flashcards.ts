import { shuffle } from "./matching";

/**
 * Flashcards state: the round's cards, which one is showing and which side is
 * up, and which cards were marked known or missed. A pure reducer so the
 * rules are unit-tested apart from the UI. Cards are numbers 0..count-1.
 */
export type Mark = "known" | "missed";

export type DeckState = {
  /** Number of cards in the set. */
  count: number;
  /** The cards of this round, in the order shown. */
  order: number[];
  /** Index into `order` of the current card. */
  position: number;
  /** True when the card is turned over. */
  flipped: boolean;
  /** True once it has been turned over: it can then be marked. */
  revealed: boolean;
  marks: Record<number, Mark>;
  /** True when the results are showing. */
  done: boolean;
  shuffled: boolean;
  /** Show the definition first, and the term on the back. */
  definitionFirst: boolean;
};

export type DeckAction =
  | { type: "flip" }
  | { type: "next" }
  | { type: "previous" }
  /** Mark the current card, and move on (to the results after the last). */
  | { type: "mark"; mark: Mark }
  | { type: "finish" }
  /** A new round of these cards (see roundOrder). */
  | { type: "start"; order: number[] }
  /** Starts the round again, in the order given. */
  | { type: "setShuffled"; shuffled: boolean; order: number[] }
  /** Swaps the sides, starting over with every card in the order given. */
  | { type: "setDefinitionFirst"; definitionFirst: boolean; order: number[] };

export function startDeck(count: number): DeckState {
  return {
    count,
    order: Array.from({ length: count }, (_, card) => card),
    position: 0,
    flipped: false,
    revealed: false,
    marks: {},
    done: false,
    shuffled: false,
    definitionFirst: false,
  };
}

/** The cards in set order, or shuffled. */
export function roundOrder(
  cards: number[],
  shuffled: boolean,
  random: () => number = Math.random,
) {
  const sorted = [...cards].sort((a, b) => a - b);
  return shuffled ? shuffle(sorted, random) : sorted;
}

/** The cards of this round with this mark, or (undefined) with none. */
export function cardsMarked(state: DeckState, mark: Mark | undefined) {
  return state.order.filter((card) => state.marks[card] === mark);
}

const unturned = { flipped: false, revealed: false };

export function deckReducer(state: DeckState, action: DeckAction): DeckState {
  if (state.count === 0) return state;
  const last = state.position >= state.order.length - 1;
  const round = (order: number[]) => ({
    ...state,
    ...unturned,
    order,
    position: 0,
    marks: {},
    done: false,
  });
  switch (action.type) {
    case "start":
      return action.order.length > 0 ? round(action.order) : state;
    case "setShuffled":
      return { ...round(action.order), shuffled: action.shuffled };
    case "setDefinitionFirst":
      return {
        ...round(action.order),
        definitionFirst: action.definitionFirst,
      };
  }
  // The rest act on the current card.
  if (state.done) return state;
  switch (action.type) {
    case "flip":
      return { ...state, flipped: !state.flipped, revealed: true };
    // Moving past either end does nothing (the buttons are disabled there).
    case "next":
      return last
        ? state
        : { ...state, ...unturned, position: state.position + 1 };
    case "previous":
      return state.position > 0
        ? { ...state, ...unturned, position: state.position - 1 }
        : state;
    case "mark": {
      const card = state.order[state.position];
      const marks = { ...state.marks, [card]: action.mark };
      return last
        ? { ...state, marks, done: true }
        : { ...state, ...unturned, marks, position: state.position + 1 };
    }
    case "finish":
      return { ...state, done: true };
  }
}

/**
 * Whether nothing is lost by starting over: on the first card of a round of
 * every card, with none marked.
 */
export function atStart(state: DeckState) {
  return (
    !state.done &&
    state.position === 0 &&
    state.order.length === state.count &&
    Object.keys(state.marks).length === 0
  );
}

/** The action a key press means, if any. Up and down are left to scrolling. */
export function deckActionForKey(key: string): DeckAction | null {
  switch (key) {
    case "ArrowRight":
      return { type: "next" };
    case "ArrowLeft":
      return { type: "previous" };
    case " ":
    case "Enter":
      return { type: "flip" };
    default:
      return null;
  }
}

/** A saved round read back, or null if it isn't one for this many cards. */
export function parseDeck(
  text: string | null,
  count: number,
): DeckState | null {
  try {
    const saved = JSON.parse(text ?? "null") as DeckState | null;
    const isCard = (card: unknown) =>
      Number.isInteger(card) &&
      (card as number) >= 0 &&
      (card as number) < count;
    if (
      saved?.count !== count ||
      !Array.isArray(saved.order) ||
      !saved.order.every(isCard) ||
      !(Number.isInteger(saved.position) && saved.position >= 0) ||
      saved.position >= saved.order.length ||
      typeof saved.marks !== "object" ||
      saved.marks === null
    ) {
      return null;
    }
    return saved;
  } catch {
    return null;
  }
}
