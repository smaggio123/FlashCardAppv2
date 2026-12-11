import { normalizeAnswer } from "./answers";
import { shuffle } from "./matching";
import type { AnswerSide } from "./written";

/**
 * Test mode's question generator: builds a list of questions from a set's
 * cards, given how many of each type to make (the mix). Questions refer to
 * cards by index and carry everything the UI needs to show them (which
 * cards are options, which statement is false, and so on); grading comes
 * in a later step.
 *
 * Randomness comes in as a function, so the same source gives the same
 * test. Whatever the mix asks for is what comes back: if there are more
 * questions than cards, cards are used again (every card once before any
 * repeats, and never twice in a row).
 */
export type QuestionType =
  "trueFalse" | "multipleChoice" | "matching" | "written";

export type Question =
  /** "The term means the definition of card `shown`": true if shown === card. */
  | { type: "trueFalse"; card: number; shown: number; isTrue: boolean }
  /** Pick the definition for a term, from options (card indexes) that include `card`. */
  | { type: "multipleChoice"; card: number; options: number[] }
  /** Match these cards' terms (in order) to their definitions (shuffled). */
  | { type: "matching"; cards: number[]; definitions: number[] }
  /** Type one side of a card, given the other. */
  | { type: "written"; card: number; answerWith: AnswerSide };

/** How many questions of each type to make. */
export type TestMix = Record<QuestionType, number>;

export const QUESTION_TYPES: {
  type: QuestionType;
  name: string;
  description: string;
}[] = [
  {
    type: "trueFalse",
    name: "True / false",
    description: "Does this term match this definition?",
  },
  {
    type: "multipleChoice",
    name: "Multiple choice",
    description: "Pick the right definition from up to four.",
  },
  {
    type: "matching",
    name: "Matching",
    description: "Match a few terms to their definitions.",
  },
  {
    type: "written",
    name: "Written",
    description: "Type the term or the definition.",
  },
];

/** Most questions of one type in a test. */
export const MAX_PER_TYPE = 50;
/** Options in a multiple-choice question: the answer and up to 3 others. */
export const CHOICES = 4;
/** Pairs in a matching question by default, if the set has that many. */
export const MATCHING_GROUP = 4;
export const MIN_MATCHING_PAIRS = 2;
export const MAX_MATCHING_PAIRS = 12;
/** The default test: this many questions, if the set has them. */
export const DEFAULT_TOTAL = 10;

type CardText = { term: string; definition: string };

/**
 * Which types this set can make. Anything but written needs a wrong
 * answer to exist, so at least two different definitions (matching: two
 * different pairs).
 */
export function availableTypes(
  cards: CardText[],
): Record<QuestionType, boolean> {
  const definitions = new Set(cards.map((c) => normalizeAnswer(c.definition)));
  const pairs = new Set(
    cards.map(
      (c) => `${normalizeAnswer(c.term)}\n${normalizeAnswer(c.definition)}`,
    ),
  );
  const canContrast = definitions.size >= 2;
  return {
    trueFalse: canContrast,
    multipleChoice: canContrast,
    matching: pairs.size >= 2,
    written: cards.length >= 1,
  };
}

export function mixTotal(mix: TestMix) {
  return QUESTION_TYPES.reduce((sum, { type }) => sum + mix[type], 0);
}

/** `total` questions split evenly over `types` (extras go to the first). */
export function evenMix(total: number, types: QuestionType[]): TestMix {
  const mix: TestMix = {
    trueFalse: 0,
    multipleChoice: 0,
    matching: 0,
    written: 0,
  };
  types.forEach((type, i) => {
    mix[type] =
      Math.floor(total / types.length) + (i < total % types.length ? 1 : 0);
  });
  return mix;
}

/**
 * The mix a set starts with: up to 10 questions over every type it can
 * make (or, if `only` is given, over those of them in `only`).
 */
export function defaultMix(
  cards: CardText[],
  only: readonly QuestionType[] = QUESTION_TYPES.map((t) => t.type),
): TestMix {
  const available = availableTypes(cards);
  const types = QUESTION_TYPES.map((t) => t.type).filter(
    (t) => available[t] && only.includes(t),
  );
  return evenMix(Math.min(DEFAULT_TOTAL, cards.length), types);
}

/** Cycles through every card in shuffled order, never repeating back to back. */
function makeDeck(count: number, random: () => number) {
  let queue: number[] = [];
  let last = -1;
  return () => {
    if (queue.length === 0) {
      queue = shuffle(
        Array.from({ length: count }, (_, i) => i),
        random,
      );
      if (queue[0] === last && count > 1) {
        [queue[0], queue[queue.length - 1]] = [
          queue[queue.length - 1],
          queue[0],
        ];
      }
    }
    last = queue.shift()!;
    return last;
  };
}

/** How many written questions must ask for each side; the rest are random. */
export type WrittenSides = Record<AnswerSide, number>;

/** The side each written question asks for, in order. */
function writtenSides(
  count: number,
  wanted: WrittenSides,
  random: () => number,
): AnswerSide[] {
  const fixed: AnswerSide[] = [
    ...Array<AnswerSide>(wanted.term).fill("term"),
    ...Array<AnswerSide>(wanted.definition).fill("definition"),
  ].slice(0, count);
  while (fixed.length < count) {
    fixed.push(random() < 0.5 ? "term" : "definition");
  }
  return shuffle(fixed, random);
}

/**
 * Builds a test with exactly `mix` questions of each type, in random order.
 * Throws if the mix asks for a type the set can't make (see
 * `availableTypes`).
 */
export function generateTest(
  cards: CardText[],
  mix: TestMix,
  random: () => number,
  {
    matchingPairs = MATCHING_GROUP,
    written = { term: 0, definition: 0 },
  }: { matchingPairs?: number; written?: WrittenSides } = {},
): Question[] {
  const available = availableTypes(cards);
  for (const { type, name } of QUESTION_TYPES) {
    if (mix[type] > 0 && !available[type]) {
      throw new RangeError(`This set can't make ${name} questions.`);
    }
  }

  const definitionKeys = cards.map((c) => normalizeAnswer(c.definition));
  const nextCard = makeDeck(cards.length, random);

  /** Cards whose definition differs from this card's, shuffled. */
  const others = (card: number) =>
    shuffle(
      cards
        .map((_, i) => i)
        .filter((i) => definitionKeys[i] !== definitionKeys[card]),
      random,
    );

  const types = shuffle(
    QUESTION_TYPES.flatMap(({ type }) =>
      Array.from({ length: mix[type] }, () => type),
    ),
    random,
  );

  const sides = writtenSides(mix.written, written, random);

  return types.map((type): Question => {
    switch (type) {
      case "trueFalse": {
        const card = nextCard();
        const wrong = others(card)[0];
        const isTrue = wrong === undefined || random() < 0.5;
        return { type, card, shown: isTrue ? card : wrong, isTrue };
      }
      case "multipleChoice": {
        const card = nextCard();
        // Wrong options have different definitions from the answer and
        // from each other, so no two options read the same.
        const options = [card];
        const seen = new Set([definitionKeys[card]]);
        for (const other of others(card)) {
          if (options.length === CHOICES) break;
          if (seen.has(definitionKeys[other])) continue;
          seen.add(definitionKeys[other]);
          options.push(other);
        }
        return { type, card, options: shuffle(options, random) };
      }
      case "matching": {
        const group: number[] = [];
        const size = Math.min(matchingPairs, cards.length);
        while (group.length < size) {
          const card = nextCard();
          if (!group.includes(card)) group.push(card);
        }
        return { type, cards: group, definitions: shuffle(group, random) };
      }
      case "written":
        return { type, card: nextCard(), answerWith: sides.pop()! };
    }
  });
}
