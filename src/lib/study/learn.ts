/**
 * Learn mode state: a round goes through cards in order. For each, the
 * user types the term (checked → correct or incorrect) or gives up with
 * Show (revealed, counts as missed). After a correct answer they continue;
 * after a miss they must copy the right term out first, and only a
 * matching copy moves on. After the last card the round is finished:
 * practise the missed cards, or start over.
 *
 * Cards are referred to by index, so this works for any card shape.
 */
export type LearnStatus = "answering" | "correct" | "incorrect" | "revealed";

export type LearnState = {
  /** Number of cards in the whole set. */
  total: number;
  /** Indexes of the cards in this round, in order. */
  round: number[];
  /** Position in `round`; equal to its length once the round is done. */
  position: number;
  status: LearnStatus;
  /** Cards answered wrong or revealed this round, in order. */
  missed: number[];
};

export type LearnAction =
  | { type: "check"; correct: boolean }
  | { type: "reveal" }
  /** After a correct answer. */
  | { type: "continue" }
  /** After a miss: the user typed the term out; moves on only if it matched. */
  | { type: "copy"; matches: boolean }
  | { type: "practiceMissed" }
  | { type: "restart" };

export function startLearn(total: number): LearnState {
  return roundOf(
    total,
    Array.from({ length: total }, (_, i) => i),
  );
}

function roundOf(total: number, round: number[]): LearnState {
  return { total, round, position: 0, status: "answering", missed: [] };
}

export function isFinished(state: LearnState) {
  return state.position >= state.round.length;
}

/** The card being asked, or undefined once the round is finished. */
export function currentCard(state: LearnState): number | undefined {
  return state.round[state.position];
}

/** Correct answers so far this round. */
export function correctCount(state: LearnState) {
  const answered =
    state.position +
    (state.status === "answering" || isFinished(state) ? 0 : 1);
  return answered - state.missed.length;
}

export function learnReducer(
  state: LearnState,
  action: LearnAction,
): LearnState {
  const card = currentCard(state);
  switch (action.type) {
    case "check":
      if (card === undefined || state.status !== "answering") return state;
      return action.correct
        ? { ...state, status: "correct" }
        : { ...state, status: "incorrect", missed: [...state.missed, card] };
    case "reveal":
      if (card === undefined || state.status !== "answering") return state;
      return { ...state, status: "revealed", missed: [...state.missed, card] };
    case "continue":
      return state.status === "correct" ? advance(state) : state;
    case "copy":
      if (state.status !== "incorrect" && state.status !== "revealed") {
        return state;
      }
      return action.matches ? advance(state) : state;
    case "practiceMissed":
      if (!isFinished(state) || state.missed.length === 0) return state;
      return roundOf(state.total, state.missed);
    case "restart":
      return startLearn(state.total);
  }
}

function advance(state: LearnState): LearnState {
  return { ...state, position: state.position + 1, status: "answering" };
}
