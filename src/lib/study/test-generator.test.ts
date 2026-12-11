import { describe, expect, it } from "vitest";
import { normalizeAnswer } from "./answers";
import {
  CHOICES,
  MATCHING_GROUP,
  type Question,
  type QuestionType,
  type TestMix,
  availableTypes,
  defaultMix,
  evenMix,
  generateTest,
  mixTotal,
} from "./test-generator";

/** A seeded random source, so tests are repeatable. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return seed / 2 ** 31;
  };
}

const cards = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    term: `Term ${i + 1}`,
    definition: `Definition ${i + 1}`,
  }));

const mix = (m: Partial<TestMix>): TestMix => ({
  trueFalse: 0,
  multipleChoice: 0,
  matching: 0,
  written: 0,
  ...m,
});

const count = (questions: Question[], type: QuestionType) =>
  questions.filter((q) => q.type === type).length;

describe("generateTest count and types", () => {
  it("puts the chosen number of pairs in each matching question", () => {
    for (const matchingPairs of [2, 6, 12]) {
      const questions = generateTest(
        cards(12),
        mix({ matching: 3 }),
        seeded(4),
        { matchingPairs },
      );
      for (const q of questions) {
        if (q.type !== "matching") throw new Error(q.type);
        expect(new Set(q.cards).size).toBe(matchingPairs);
        expect(q.definitions).toHaveLength(matchingPairs);
      }
    }
  });

  it("returns the requested number of each type", () => {
    const requested = mix({
      trueFalse: 3,
      multipleChoice: 4,
      matching: 2,
      written: 5,
    });
    const questions = generateTest(cards(12), requested, seeded(1));
    expect(questions).toHaveLength(14);
    expect(questions).toHaveLength(mixTotal(requested));
    for (const type of Object.keys(requested) as QuestionType[]) {
      expect(count(questions, type)).toBe(requested[type]);
    }
  });

  it("returns only the types asked for", () => {
    for (const type of [
      "trueFalse",
      "multipleChoice",
      "matching",
      "written",
    ] as const) {
      const questions = generateTest(cards(6), mix({ [type]: 3 }), seeded(2));
      expect(questions.map((q) => q.type)).toEqual([type, type, type]);
    }
  });

  it("returns nothing for an empty mix", () => {
    expect(generateTest(cards(5), mix({}), seeded(1))).toEqual([]);
  });

  it("returns the full count even with more questions than cards", () => {
    const requested = mix({ trueFalse: 5, multipleChoice: 5, written: 10 });
    const questions = generateTest(cards(3), requested, seeded(3));
    expect(questions).toHaveLength(20);
    expect(count(questions, "written")).toBe(10);
  });

  it("mixes the types in a random order, not grouped", () => {
    const questions = generateTest(
      cards(10),
      mix({ trueFalse: 5, multipleChoice: 5 }),
      seeded(4),
    );
    const types = questions.map((q) => q.type).join();
    expect(types).not.toBe([...questions.map((q) => q.type)].sort().join());
  });

  it("gives the same test for the same random source, another for another", () => {
    const requested = mix({ trueFalse: 3, multipleChoice: 3, written: 3 });
    const a = generateTest(cards(9), requested, seeded(5));
    expect(generateTest(cards(9), requested, seeded(5))).toEqual(a);
    expect(generateTest(cards(9), requested, seeded(6))).not.toEqual(a);
  });

  it("uses every card before repeating any, and never the same twice in a row", () => {
    const questions = generateTest(cards(5), mix({ written: 10 }), seeded(7));
    const used = questions.map((q) => (q.type === "written" ? q.card : -1));
    expect(new Set(used.slice(0, 5)).size).toBe(5);
    expect(new Set(used.slice(5)).size).toBe(5);
    used.slice(1).forEach((card, i) => expect(card).not.toBe(used[i]));
  });
});

describe("question details", () => {
  const set = cards(10);
  const normalized = (card: number) => normalizeAnswer(set[card].definition);

  it("multiple choice has four options, the answer once, none repeated", () => {
    const questions = generateTest(set, mix({ multipleChoice: 20 }), seeded(8));
    for (const q of questions) {
      if (q.type !== "multipleChoice") throw new Error("wrong type");
      expect(q.options).toHaveLength(CHOICES);
      expect(q.options.filter((c) => c === q.card)).toHaveLength(1);
      expect(new Set(q.options).size).toBe(q.options.length);
    }
  });

  it("multiple choice distractors never read like the answer", () => {
    // Cards 0 and 1 share a definition, and 2 and 3 do too.
    const twins = [
      { term: "a", definition: "same" },
      { term: "b", definition: "SAME " },
      { term: "c", definition: "other" },
      { term: "d", definition: "other" },
      { term: "e", definition: "third" },
      { term: "f", definition: "fourth" },
    ];
    const keys = twins.map((c) => normalizeAnswer(c.definition));
    for (const q of generateTest(
      twins,
      mix({ multipleChoice: 30 }),
      seeded(9),
    )) {
      if (q.type !== "multipleChoice") throw new Error("wrong type");
      const options = q.options.map((c) => keys[c]);
      expect(new Set(options).size).toBe(options.length);
      expect(options.filter((o) => o === keys[q.card])).toHaveLength(1);
    }
  });

  it("multiple choice has fewer options in a small set", () => {
    const [q] = generateTest(cards(2), mix({ multipleChoice: 1 }), seeded(1));
    expect(q.type === "multipleChoice" && q.options.sort()).toEqual([0, 1]);
  });

  it("true/false statements are true when they show the card's own definition", () => {
    const questions = generateTest(set, mix({ trueFalse: 40 }), seeded(10));
    expect(questions.some((q) => q.type === "trueFalse" && q.isTrue)).toBe(
      true,
    );
    expect(questions.some((q) => q.type === "trueFalse" && !q.isTrue)).toBe(
      true,
    );
    for (const q of questions) {
      if (q.type !== "trueFalse") throw new Error("wrong type");
      if (q.isTrue) expect(q.shown).toBe(q.card);
      else expect(normalized(q.shown)).not.toBe(normalized(q.card));
    }
  });

  it("matching groups distinct cards, with the definitions shuffled", () => {
    for (const q of generateTest(set, mix({ matching: 10 }), seeded(11))) {
      if (q.type !== "matching") throw new Error("wrong type");
      expect(q.cards).toHaveLength(MATCHING_GROUP);
      expect(new Set(q.cards).size).toBe(MATCHING_GROUP);
      expect([...q.definitions].sort()).toEqual([...q.cards].sort());
    }
    const [small] = generateTest(cards(3), mix({ matching: 1 }), seeded(1));
    expect(small.type === "matching" && small.cards).toHaveLength(3);
  });

  it("written questions ask for the sides wanted, the rest at random", () => {
    const sides = (written: { term: number; definition: number }) =>
      generateTest(set, mix({ written: 10 }), seeded(12), { written }).map(
        (q) => (q.type === "written" ? q.answerWith : null),
      );
    const count = (list: (string | null)[], side: string) =>
      list.filter((s) => s === side).length;

    const both = sides({ term: 3, definition: 7 });
    expect(count(both, "term")).toBe(3);
    expect(count(both, "definition")).toBe(7);
    expect(count(sides({ term: 10, definition: 0 }), "term")).toBe(10);
    expect(count(sides({ term: 0, definition: 10 }), "definition")).toBe(10);

    const some = sides({ term: 2, definition: 1 });
    expect(count(some, "term")).toBeGreaterThanOrEqual(2);
    expect(count(some, "definition")).toBeGreaterThanOrEqual(1);

    const random = sides({ term: 0, definition: 0 });
    expect(count(random, "term")).toBeGreaterThan(0);
    expect(count(random, "definition")).toBeGreaterThan(0);
    // Asking for more than there are keeps to the number of questions.
    expect(sides({ term: 20, definition: 20 })).toHaveLength(10);
  });

  it("only uses cards that exist", () => {
    const questions = generateTest(
      cards(4),
      mix({ trueFalse: 4, multipleChoice: 4, matching: 4, written: 4 }),
      seeded(13),
    );
    const used = questions.flatMap((q) =>
      q.type === "matching"
        ? q.cards
        : q.type === "multipleChoice"
          ? q.options
          : q.type === "trueFalse"
            ? [q.card, q.shown]
            : [q.card],
    );
    for (const card of used) expect(card).toBeGreaterThanOrEqual(0);
    for (const card of used) expect(card).toBeLessThan(4);
  });
});

describe("availability", () => {
  it("any set can make written questions; the rest need something to contrast", () => {
    expect(availableTypes([])).toMatchObject({ written: false });
    expect(availableTypes(cards(1))).toEqual({
      trueFalse: false,
      multipleChoice: false,
      matching: false,
      written: true,
    });
    expect(availableTypes(cards(2))).toEqual({
      trueFalse: true,
      multipleChoice: true,
      matching: true,
      written: true,
    });
  });

  it("needs different definitions, ignoring case and spacing", () => {
    const same = [
      { term: "a", definition: "same" },
      { term: "b", definition: " SAME" },
    ];
    expect(availableTypes(same)).toMatchObject({
      trueFalse: false,
      multipleChoice: false,
      matching: true,
    });
    const duplicate = [same[0], { ...same[0], term: "A" }];
    expect(availableTypes(duplicate).matching).toBe(false);
  });

  it("refuses a type the set can't make", () => {
    expect(() =>
      generateTest(cards(1), mix({ multipleChoice: 1 }), seeded(1)),
    ).toThrow(RangeError);
    expect(generateTest(cards(1), mix({ written: 2 }), seeded(1))).toHaveLength(
      2,
    );
  });
});

describe("mixes", () => {
  it("splits a total evenly, extras first", () => {
    expect(evenMix(10, ["trueFalse", "written"])).toEqual(
      mix({ trueFalse: 5, written: 5 }),
    );
    expect(
      evenMix(10, ["trueFalse", "multipleChoice", "matching", "written"]),
    ).toEqual({ trueFalse: 3, multipleChoice: 3, matching: 2, written: 2 });
    expect(evenMix(0, ["written"])).toEqual(mix({}));
  });

  it("starts a set with up to 10 questions over what it can make", () => {
    expect(mixTotal(defaultMix(cards(30)))).toBe(10);
    expect(mixTotal(defaultMix(cards(4)))).toBe(4);
    expect(defaultMix(cards(1))).toEqual(mix({ written: 1 }));
    expect(
      generateTest(cards(30), defaultMix(cards(30)), seeded(1)),
    ).toHaveLength(10);
  });
});

describe("defaultMix with only some types", () => {
  it("spreads the default over just those types", () => {
    expect(defaultMix(cards(30), ["trueFalse", "multipleChoice"])).toEqual(
      mix({ trueFalse: 5, multipleChoice: 5 }),
    );
    expect(defaultMix(cards(3), ["written"])).toEqual(mix({ written: 3 }));
  });

  it("leaves out types the set can't make", () => {
    expect(defaultMix(cards(1), ["trueFalse", "written"])).toEqual(
      mix({ written: 1 }),
    );
  });
});
