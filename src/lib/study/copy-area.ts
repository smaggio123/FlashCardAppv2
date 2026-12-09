/**
 * Copy Area mode: each card shows its term, and the user types it out.
 * The term hides while they type: every keystroke (re)starts a timer, and
 * once it runs out with no more typing, the term shows again so they can
 * look. Typing the term correctly shows it for good and ends the timer;
 * then they move on to the next card.
 *
 * Time is passed in (`now`, in milliseconds), so this stays pure: the
 * component calls `expire` when `msUntilShown` says the timer is up.
 */
export const HIDE_MS = 1500;

export type CopyAreaState = {
  total: number;
  /** The card being copied; equal to `total` once every card is done. */
  position: number;
  /** When the hidden term shows again, or null while it's showing. */
  hiddenUntil: number | null;
  /** Whether the current card's term has been typed correctly. */
  correct: boolean;
};

export type CopyAreaAction =
  /** A keystroke; `correct` says whether the box now matches the term. */
  | { type: "type"; correct: boolean; now: number }
  /** Time has passed; shows the term if the timer has run out. */
  | { type: "expire"; now: number }
  /** Next card, once this one is correct. */
  | { type: "next" }
  | { type: "restart" };

export function startCopyArea(total: number): CopyAreaState {
  return { total, position: 0, hiddenUntil: null, correct: false };
}

export function copyAreaReducer(
  state: CopyAreaState,
  action: CopyAreaAction,
): CopyAreaState {
  switch (action.type) {
    case "type":
      if (state.correct || isDone(state)) return state;
      return action.correct
        ? { ...state, correct: true, hiddenUntil: null }
        : { ...state, hiddenUntil: action.now + HIDE_MS };
    case "expire":
      if (state.hiddenUntil === null || action.now < state.hiddenUntil) {
        return state;
      }
      return { ...state, hiddenUntil: null };
    case "next":
      if (!state.correct) return state;
      return {
        ...state,
        position: state.position + 1,
        hiddenUntil: null,
        correct: false,
      };
    case "restart":
      return startCopyArea(state.total);
  }
}

export function isTermShown(state: CopyAreaState) {
  return state.hiddenUntil === null;
}

/** Milliseconds until the hidden term shows again; null if it's showing. */
export function msUntilShown(state: CopyAreaState, now: number) {
  return state.hiddenUntil === null
    ? null
    : Math.max(state.hiddenUntil - now, 0);
}

export function isDone(state: CopyAreaState) {
  return state.position >= state.total;
}
