import { describe, expect, it } from "vitest";
import { filterSets, searchTerms } from "./filter-sets";

const sets = [
  { id: "1", title: "French basics" },
  { id: "2", title: "Spanish numbers" },
  { id: "3", title: "Chemical elements" },
  { id: "4", title: "Écoles et métiers" },
];
const titles = (query: string) => filterSets(sets, query).map((s) => s.title);

describe("filterSets", () => {
  it("keeps every set, in order, for a blank query", () => {
    expect(titles("")).toEqual(sets.map((s) => s.title));
    expect(titles("   ")).toEqual(sets.map((s) => s.title));
  });

  it("matches part of a title, ignoring case", () => {
    expect(titles("FRENCH")).toEqual(["French basics"]);
    expect(titles("num")).toEqual(["Spanish numbers"]);
    expect(titles("e")).toEqual(sets.map((s) => s.title));
  });

  it("needs every word, in any order", () => {
    expect(titles("basics french")).toEqual(["French basics"]);
    expect(titles("french numbers")).toEqual([]);
  });

  it("ignores accents on either side", () => {
    expect(titles("ecoles")).toEqual(["Écoles et métiers"]);
    expect(titles("Métiers")).toEqual(["Écoles et métiers"]);
    expect(
      filterSets([{ title: "Cafe vocabulary" }], "café").map((s) => s.title),
    ).toEqual(["Cafe vocabulary"]);
  });

  it("returns no sets when nothing matches", () => {
    expect(titles("biology")).toEqual([]);
  });

  it("does not change the input", () => {
    const input = [...sets];
    filterSets(input, "french");
    expect(input).toEqual(sets);
  });
});

describe("searchTerms", () => {
  it("splits on any whitespace and drops empty words", () => {
    expect(searchTerms("  French\tBasics \n")).toEqual(["french", "basics"]);
    expect(searchTerms("")).toEqual([]);
  });
});
