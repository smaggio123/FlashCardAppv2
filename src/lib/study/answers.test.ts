import { describe, expect, it } from "vitest";
import { isCorrectAnswer, normalizeAnswer, specialLetters } from "./answers";

describe("isCorrectAnswer", () => {
  it("accepts an exact match", () => {
    expect(isCorrectAnswer("Bonjour", "Bonjour")).toBe(true);
  });

  it("ignores case", () => {
    expect(isCorrectAnswer("bonjour", "Bonjour")).toBe(true);
    expect(isCorrectAnswer("BONJOUR", "Bonjour")).toBe(true);
    expect(isCorrectAnswer("ÉTÉ", "été")).toBe(true);
  });

  it("ignores whitespace at either end", () => {
    expect(isCorrectAnswer("  Bonjour \t", "Bonjour")).toBe(true);
    expect(isCorrectAnswer("Bonjour", " Bonjour\n")).toBe(true);
  });

  it("treats any run of whitespace between words as one space", () => {
    expect(isCorrectAnswer("au   revoir", "Au revoir")).toBe(true);
    expect(isCorrectAnswer("au\trevoir", "Au revoir")).toBe(true);
  });

  it("still needs the words to be separated", () => {
    expect(isCorrectAnswer("aurevoir", "Au revoir")).toBe(false);
  });

  it("counts punctuation and spelling", () => {
    expect(isCorrectAnswer("Bonjur", "Bonjour")).toBe(false);
    expect(isCorrectAnswer("Bonjour!", "Bonjour")).toBe(false);
    expect(isCorrectAnswer("Sil vous plait", "S'il vous plaît")).toBe(false);
  });

  // Typed against "Été": which of these pass under each setting.
  it.each([
    [false, false, ["Été", "été", "Ete", "ete"]],
    [true, false, ["Été", "Ete"]],
    [false, true, ["Été", "été"]],
    [true, true, ["Été"]],
  ])("matchCase %s, matchAccents %s", (matchCase, matchAccents, accepted) => {
    const passed = ["Été", "été", "Ete", "ete"].filter((typed) =>
      isCorrectAnswer(typed, "Été", { matchCase, matchAccents }),
    );
    expect(passed).toEqual(accepted);
  });

  it("only drops accents from Latin and Greek letters", () => {
    expect(isCorrectAnswer("nino", "niño")).toBe(true);
    expect(isCorrectAnswer("か", "が")).toBe(false);
  });

  it("treats composed and decomposed accents as the same", () => {
    const composed = "caf\u00e9"; // é as one character
    const decomposed = "cafe\u0301"; // e + combining acute accent
    expect(isCorrectAnswer(decomposed, composed)).toBe(true);
    expect(isCorrectAnswer(composed, decomposed)).toBe(true);
  });

  it("never accepts an empty or blank answer", () => {
    expect(isCorrectAnswer("", "")).toBe(false);
    expect(isCorrectAnswer("   ", " ")).toBe(false);
    expect(isCorrectAnswer("", "Bonjour")).toBe(false);
  });
});

describe("normalizeAnswer", () => {
  it("lowercases, trims and collapses whitespace", () => {
    expect(normalizeAnswer("  Au \n  Revoir  ")).toBe("au revoir");
  });
});

describe("specialLetters", () => {
  it("lists each special letter once, lowercased", () => {
    expect(specialLetters(["Él está", "¿Año?", "straße, 日本"])).toEqual([
      "¿",
      "á",
      "é",
      "ñ",
      "ß",
    ]);
    expect(specialLetters(["plain"])).toEqual([]);
  });
});
