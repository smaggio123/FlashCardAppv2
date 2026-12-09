/**
 * Flashcards mode state: which card is showing and which side is up.
 * A pure reducer so the rules are unit-tested apart from the UI.
 */
export type DeckState = {
  /** Number of cards in the deck. */
  count: number;
  /** Index of the current card, 0-based. */
  index: number;
  /** True when the definition side is showing. */
  flipped: boolean;
};

export type DeckAction =
  | { type: "flip" }
  | { type: "next" }
  | { type: "previous" }
  | { type: "restart" };

export function startDeck(count: number): DeckState {
  return { count, index: 0, flipped: false };
}

export function deckReducer(state: DeckState, action: DeckAction): DeckState {
  if (state.count === 0) return state;
  switch (action.type) {
    case "flip":
      return { ...state, flipped: !state.flipped };
    // Moving always shows the new card's term first. Moving past either end
    // does nothing (the buttons are disabled there).
    case "next":
      return state.index < state.count - 1
        ? { ...state, index: state.index + 1, flipped: false }
        : state;
    case "previous":
      return state.index > 0
        ? { ...state, index: state.index - 1, flipped: false }
        : state;
    case "restart":
      return startDeck(state.count);
  }
}

/** The action a key press means, if any. */
export function deckActionForKey(key: string): DeckAction | null {
  switch (key) {
    case "ArrowRight":
      return { type: "next" };
    case "ArrowLeft":
      return { type: "previous" };
    case " ":
    case "Enter":
    case "ArrowUp":
    case "ArrowDown":
      return { type: "flip" };
    default:
      return null;
  }
}
