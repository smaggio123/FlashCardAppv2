import { describe, expect, it } from "vitest";
import { isCorrectAnswer, normalizeAnswer } from "./answers";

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

  it("counts accents, punctuation and spelling", () => {
    expect(isCorrectAnswer("ete", "été")).toBe(false);
    expect(isCorrectAnswer("Sil vous plait", "S'il vous plaît")).toBe(false);
    expect(isCorrectAnswer("Bonjur", "Bonjour")).toBe(false);
    expect(isCorrectAnswer("Bonjour!", "Bonjour")).toBe(false);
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
