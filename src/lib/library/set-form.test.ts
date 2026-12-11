import { describe, expect, it } from "vitest";
import {
  DEFINITION_MAX_LENGTH,
  MAX_PAIRS,
  TERM_MAX_LENGTH,
  parseSetForm,
  type SetFormInput,
} from "./set-form";

const off = { matchCase: false, matchAccents: false };

const valid: SetFormInput = {
  title: "  French basics ",
  folderId: "folder-1",
  terms: ["bonjour", " merci ", "au revoir"],
  definitions: ["hello", "thank you", " goodbye "],
};

describe("parseSetForm", () => {
  it("allows 250 pairs per set", () => {
    expect(MAX_PAIRS).toBe(250);
  });

  it("keeps each row's pair id with its row, past dropped blank rows", () => {
    const result = parseSetForm({
      ...valid,
      ids: ["a", "b", ""],
      terms: ["", "two", "three"],
      definitions: ["", "dos", "tres"],
    });
    expect(result.ok && result.data.pairs).toEqual([
      { id: "b", term: "two", definition: "dos", ...off },
      { term: "three", definition: "tres", ...off },
    ]);
  });

  it("accepts a valid set, trimming every field", () => {
    expect(parseSetForm(valid)).toEqual({
      ok: true,
      data: {
        title: "French basics",
        folderId: "folder-1",
        pairs: [
          { term: "bonjour", definition: "hello", ...off },
          { term: "merci", definition: "thank you", ...off },
          { term: "au revoir", definition: "goodbye", ...off },
        ],
      },
    });
  });

  it("drops blank rows and keeps the order of the rest", () => {
    const result = parseSetForm({
      ...valid,
      terms: ["", "un", "  ", "deux", ""],
      definitions: ["", "one", " ", "two"],
    });
    expect(result.ok && result.data.pairs).toEqual([
      { term: "un", definition: "one", ...off },
      { term: "deux", definition: "two", ...off },
    ]);
  });

  it("keeps each row's case and accent boxes with its pair", () => {
    const result = parseSetForm({
      ...valid,
      terms: ["", "un", "deux"],
      definitions: ["", "one", "two"],
      matchCase: [true, true, false],
      matchAccents: [false, false, true],
    });
    expect(result.ok && result.data.pairs).toMatchObject([
      { term: "un", matchCase: true, matchAccents: false },
      { term: "deux", matchCase: false, matchAccents: true },
    ]);
  });

  it("flags rows with only one side filled in, by their form position", () => {
    const result = parseSetForm({
      ...valid,
      terms: ["", "un", ""],
      definitions: ["", "", "two"],
    });
    expect(result).toEqual({
      ok: false,
      errors: {
        rows: {
          1: { definition: "Add a definition, or clear this row." },
          2: { term: "Add a term, or clear this row." },
        },
      },
    });
  });

  it("needs a title, a folder and at least one pair", () => {
    const result = parseSetForm({
      title: "  ",
      folderId: "",
      terms: ["", ""],
      definitions: ["", ""],
    });
    expect(result).toEqual({
      ok: false,
      errors: {
        title: "Enter a title.",
        folderId: "Choose a folder.",
        pairs: "Add at least one term and definition.",
      },
    });
  });

  it("stores line breaks in definitions as \\n", () => {
    const result = parseSetForm({
      ...valid,
      terms: ["Earth"],
      definitions: ["Our home\r\nThird from the Sun\rBlue"],
    });
    expect(result.ok && result.data.pairs[0].definition).toBe(
      "Our home\nThird from the Sun\nBlue",
    );
  });

  it("limits term and definition length", () => {
    const result = parseSetForm({
      ...valid,
      terms: ["a".repeat(TERM_MAX_LENGTH + 1)],
      definitions: ["b".repeat(DEFINITION_MAX_LENGTH + 1)],
    });
    expect(result.ok === false && result.errors.rows?.[0]).toEqual({
      term: `Keep terms to ${TERM_MAX_LENGTH} characters or fewer.`,
      definition: `Keep definitions to ${DEFINITION_MAX_LENGTH} characters or fewer.`,
    });
  });

  it("limits the number of pairs", () => {
    const many = Array.from({ length: MAX_PAIRS + 1 }, (_, i) => `${i}`);
    const result = parseSetForm({ ...valid, terms: many, definitions: many });
    expect(result.ok === false && result.errors.pairs).toBe(
      `A set can have up to ${MAX_PAIRS} terms.`,
    );
  });
});
