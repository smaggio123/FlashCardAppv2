/**
 * Learn mode state: a round goes through cards in order. For each, the
 * user types the term (checked → correct or incorrect) or gives up with
 * Show (revealed, counts as missed). After a correct answer they continue;
 * after a miss they must copy the right term out first, and only a
 * matching copy moves on. A typed answer marked wrong can be overridden
 * ("I was right"). After the last card the round is finished: practise the
 * missed cards, or start over.
 *
 * Learn itself also lets the user shuffle and pick which side to answer
 * with (learnSessionReducer).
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
  /** After a typed answer marked wrong: count it as right and move on. */
  | { type: "override" }
  /** A new round of these cards, in this order. */
  | { type: "start"; order: number[] }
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
    case "override":
      if (state.status !== "incorrect") return state;
      return advance({ ...state, missed: state.missed.slice(0, -1) });
    case "start":
      return action.order.length > 0
        ? roundOf(state.total, action.order)
        : state;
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

/** Learn's round, plus its two settings. */
export type LearnSessionState = LearnState & {
  shuffled: boolean;
  answerWith: "term" | "definition";
};

export type LearnSessionAction =
  | LearnAction
  /** Starts again with every card, in the order given. */
  | { type: "setShuffled"; shuffled: boolean; order: number[] }
  | {
      type: "setAnswerWith";
      answerWith: "term" | "definition";
      order: number[];
    };

export function startLearnSession(total: number): LearnSessionState {
  return { ...startLearn(total), shuffled: false, answerWith: "definition" };
}

export function learnSessionReducer(
  state: LearnSessionState,
  action: LearnSessionAction,
): LearnSessionState {
  const { shuffled, answerWith, ...round } = state;
  switch (action.type) {
    case "setShuffled":
      return {
        ...roundOf(state.total, action.order),
        shuffled: action.shuffled,
        answerWith,
      };
    case "setAnswerWith":
      return {
        ...roundOf(state.total, action.order),
        shuffled,
        answerWith: action.answerWith,
      };
    default: {
      const next = learnReducer(round, action);
      return next === round ? state : { ...next, shuffled, answerWith };
    }
  }
}

/** Whether starting over would lose nothing: nothing done in a full round. */
export function atRoundStart(state: LearnState) {
  return (
    state.position === 0 &&
    state.status === "answering" &&
    state.round.length === state.total
  );
}
