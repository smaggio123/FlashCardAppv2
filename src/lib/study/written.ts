import {
  type LearnAction,
  type LearnState,
  learnReducer,
  startLearn,
} from "./learn";

/**
 * Written mode: like Learn, but the user picks which side to answer with,
 * and can ask for a hint instead of giving up. A round works the same way
 * (check, copy out a miss, practise the missed cards), so the round state
 * is Learn's, plus how many hints the current answer has had.
 */
export type AnswerSide = "term" | "definition";

export type WrittenState = LearnState & {
  /** Hints taken on the current answer. */
  hints: number;
};

export type WrittenAction =
  | LearnAction
  /** Take one more hint, up to `max` (from `maxHints`). */
  | { type: "hint"; max: number };

export function startWritten(total: number): WrittenState {
  return { ...startLearn(total), hints: 0 };
}

export function writtenReducer(
  state: WrittenState,
  action: WrittenAction,
): WrittenState {
  if (action.type === "hint") {
    if (state.status !== "answering" || state.position >= state.round.length) {
      return state;
    }
    if (state.hints >= action.max) return state;
    return { ...state, hints: state.hints + 1 };
  }
  const { hints, ...learn } = state;
  const next = learnReducer(learn, action);
  if (next === learn) return state;
  // A new card (or a new round) starts with no hints.
  const sameCard =
    next.round === learn.round && next.position === learn.position;
  return { ...next, hints: sameCard ? hints : 0 };
}

const LETTER = /[\p{L}\p{N}]/u;
const LETTERS = /[\p{L}\p{N}]/gu;

/** The most of an answer that hints will ever show. */
const HINT_CAP = 0.6;

/**
 * How hints work through an answer. One of several words is revealed by
 * whole words, about a quarter at a time (one to three); a single word two
 * letters at a time. Either way they stop at about 60%, and never show it
 * all.
 */
function hintPlan(answer: string) {
  const text = answer.normalize("NFC").trim().replace(/\s+/g, " ");
  const words = text.split(" ").filter((word) => LETTER.test(word)).length;
  const byWord = words > 1;
  const size = byWord ? words : (text.match(LETTERS)?.length ?? 0);
  return {
    text,
    byWord,
    step: byWord ? Math.min(Math.max(Math.round(words / 4), 1), 3) : 2,
    limit: Math.max(Math.min(Math.round(size * HINT_CAP), size - 1), 0),
  };
}

/** How many hints an answer allows. A one-letter answer gets none. */
export function maxHints(answer: string) {
  const { step, limit } = hintPlan(answer);
  return Math.ceil(limit / step);
}

/**
 * The answer as it looks after `hints` hints, the rest as underscores.
 * Spaces and punctuation always show, so the hint also gives the shape of
 * the answer: hintText("Le chat", 1) is "Le ____".
 */
export function hintText(answer: string, hints: number) {
  const { text, byWord, step, limit } = hintPlan(answer);
  const shown = Math.min(hints * step, limit);
  let seen = 0;
  const hide = (char: string) => {
    seen += 1;
    return seen <= shown ? char : "_";
  };
  if (!byWord) return text.replace(LETTERS, hide);
  return text
    .split(" ")
    .map((word) => {
      if (!LETTER.test(word)) return word;
      seen += 1;
      return seen <= shown ? word : word.replace(LETTERS, "_");
    })
    .join(" ");
}

/** The side shown as the prompt when answering with `side`. */
export function promptSide(side: AnswerSide): AnswerSide {
  return side === "term" ? "definition" : "term";
}
