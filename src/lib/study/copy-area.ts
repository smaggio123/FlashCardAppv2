/**
 * Copy Area mode: each card shows its term and definition, and the user
 * types one of them out. It hides while they type: after a short pause with
 * no typing a countdown starts, and once it runs out the answer shows again
 * so they can look. Show brings it
 * back straight away. When the box matches, Submit moves on. The
 * countdown's length can be changed (`setSeconds`).
 *
 * Time is passed in (`now`, in milliseconds), so this stays pure: the
 * component calls `expire` as time passes.
 */
export const DEFAULT_SECONDS = 5;
export const MIN_SECONDS = 1;
export const MAX_SECONDS = 60;
/** How long after a keystroke before the countdown starts counting. */
export const PAUSE_MS = 1000;

export type CopyAreaState = {
  total: number;
  /** The card being copied; equal to `total` once every card is done. */
  position: number;
  /** When the hidden definition shows again, or null while it's showing. */
  hiddenUntil: number | null;
  /** Whether the box currently matches the definition. */
  correct: boolean;
  /** How long the countdown runs, in whole seconds. */
  seconds: number;
};

export type CopyAreaAction =
  /** A keystroke; `correct` says whether the box now matches. */
  | { type: "type"; correct: boolean; now: number }
  /** Time has passed; shows the definition if the countdown has run out. */
  | { type: "expire"; now: number }
  /** Show the definition now, without waiting. */
  | { type: "show" }
  /**
   * Change the countdown's length (kept within the limits). A countdown
   * already running stops and the definition shows, so the timer shows the
   * new length; it applies from the next keystroke.
   */
  | { type: "setSeconds"; seconds: number }
  /** Submit: next card, but only if the box matches. */
  | { type: "next" }
  /** Back to the first card, keeping the countdown's length. */
  | { type: "restart" };

export function startCopyArea(
  total: number,
  seconds = DEFAULT_SECONDS,
): CopyAreaState {
  return {
    total,
    position: 0,
    hiddenUntil: null,
    correct: false,
    seconds: clampSeconds(seconds),
  };
}

export function copyAreaReducer(
  state: CopyAreaState,
  action: CopyAreaAction,
): CopyAreaState {
  switch (action.type) {
    case "type":
      if (isDone(state)) return state;
      // A match shows the definition and stops the countdown; any other
      // keystroke (even one that breaks a match) hides it and restarts it.
      return action.correct
        ? { ...state, correct: true, hiddenUntil: null }
        : {
            ...state,
            correct: false,
            hiddenUntil: action.now + PAUSE_MS + state.seconds * 1000,
          };
    case "expire":
      if (state.hiddenUntil === null || action.now < state.hiddenUntil) {
        return state;
      }
      return { ...state, hiddenUntil: null };
    case "show":
      return state.hiddenUntil === null
        ? state
        : { ...state, hiddenUntil: null };
    case "setSeconds": {
      const seconds = clampSeconds(action.seconds);
      if (seconds === state.seconds && state.hiddenUntil === null) {
        return state;
      }
      return { ...state, seconds, hiddenUntil: null };
    }
    case "next":
      if (!state.correct) return state;
      return {
        ...state,
        position: state.position + 1,
        hiddenUntil: null,
        correct: false,
      };
    case "restart":
      return startCopyArea(state.total, state.seconds);
  }
}

/** A whole number of seconds within the limits; the default if not a number. */
export function clampSeconds(seconds: number) {
  if (!Number.isFinite(seconds)) return DEFAULT_SECONDS;
  return Math.min(Math.max(Math.round(seconds), MIN_SECONDS), MAX_SECONDS);
}

/**
 * Reads a typed or stored length: a number within the limits (rounded and
 * clamped), or null if it isn't a number at all.
 */
export function parseSeconds(text: string | null): number | null {
  if (text === null || text.trim() === "") return null;
  const value = Number(text);
  return Number.isFinite(value) ? clampSeconds(value) : null;
}

export function isDefinitionShown(state: CopyAreaState) {
  return state.hiddenUntil === null;
}

/** Milliseconds until the hidden definition shows; null if it's showing. */
export function msUntilShown(state: CopyAreaState, now: number) {
  return state.hiddenUntil === null
    ? null
    : Math.max(state.hiddenUntil - now, 0);
}

/**
 * The countdown as shown: whole seconds left, rounded up (5, 4, … 1), or
 * the full length while the definition is showing or the pause after a
 * keystroke is still running.
 */
export function secondsLeft(state: CopyAreaState, now: number) {
  const ms = msUntilShown(state, now);
  return ms === null
    ? state.seconds
    : Math.min(Math.ceil(ms / 1000), state.seconds);
}

export function isDone(state: CopyAreaState) {
  return state.position >= state.total;
}
