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
 * is Learn's, plus how many letters of the current answer are hinted.
 */
export type AnswerSide = "term" | "definition";

export type WrittenState = LearnState & {
  /** Letters of the current answer the hint shows. */
  hints: number;
};

export type WrittenAction =
  | LearnAction
  /** Show one more letter, up to `max` (from `maxHints`). */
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

/** Letters and digits in the answer: the ones a hint can reveal. */
function letterCount(answer: string) {
  return Array.from(answer.normalize("NFC")).filter((c) => LETTER.test(c))
    .length;
}

/**
 * How many hints an answer allows: all its letters but the last, so the
 * hint never gives the whole answer away. A one-letter answer gets none.
 */
export function maxHints(answer: string) {
  return Math.max(letterCount(answer) - 1, 0);
}

/**
 * The answer with its first `revealed` letters shown and the rest as
 * underscores. Spaces and punctuation always show, so the hint also gives
 * the shape of the answer: hintText("Le chat", 1) is "L_ ____".
 */
export function hintText(answer: string, revealed: number) {
  let shown = 0;
  return Array.from(answer.normalize("NFC").trim().replace(/\s+/g, " "))
    .map((char) => {
      if (!LETTER.test(char)) return char;
      shown += 1;
      return shown <= revealed ? char : "_";
    })
    .join("");
}

/** The side shown as the prompt when answering with `side`. */
export function promptSide(side: AnswerSide): AnswerSide {
  return side === "term" ? "definition" : "term";
}
