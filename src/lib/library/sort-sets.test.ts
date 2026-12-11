import { describe, expect, it } from "vitest";
import {
  formatSortChoice,
  isSetSort,
  parseSortChoice,
  sortSets,
} from "./sort-sets";

const set = (title: string, opened: number, edited: number) => ({
  title,
  openedAt: `2026-01-0${opened}T00:00:00.000Z`,
  editedAt: `2026-01-0${edited}T00:00:00.000Z`,
});
const sets = [set("Set 10", 1, 3), set("apples", 3, 1), set("Set 2", 2, 2)];
const titles = (list: { title: string }[]) => list.map((s) => s.title);

describe("sortSets", () => {
  it("puts the last viewed first", () => {
    expect(titles(sortSets(sets, "opened"))).toEqual([
      "apples",
      "Set 2",
      "Set 10",
    ]);
  });

  it("puts the last edited first", () => {
    expect(titles(sortSets(sets, "edited"))).toEqual([
      "Set 10",
      "Set 2",
      "apples",
    ]);
  });

  it("sorts names A to Z, ignoring case and counting numbers", () => {
    expect(titles(sortSets(sets, "name"))).toEqual([
      "apples",
      "Set 2",
      "Set 10",
    ]);
  });

  it("settles equal dates by name, and leaves the input alone", () => {
    const tied = [set("b", 1, 1), set("a", 1, 1)];
    expect(titles(sortSets(tied, "opened"))).toEqual(["a", "b"]);
    expect(titles(tied)).toEqual(["b", "a"]);
  });

  it("can turn any order around", () => {
    expect(titles(sortSets(sets, "name", true))).toEqual([
      "Set 10",
      "Set 2",
      "apples",
    ]);
    expect(titles(sortSets(sets, "opened", true))).toEqual([
      "Set 10",
      "Set 2",
      "apples",
    ]);
  });

  it("stores a choice and reads it back, ignoring junk", () => {
    const choice = { sort: "name", reversed: true } as const;
    expect(parseSortChoice(formatSortChoice(choice))).toEqual(choice);
    for (const junk of [null, "", "size", "size:reversed"]) {
      expect(parseSortChoice(junk)).toEqual({
        sort: "opened",
        reversed: false,
      });
    }
  });

  it("knows its own values", () => {
    expect(isSetSort("edited")).toBe(true);
    expect(isSetSort("size")).toBe(false);
    expect(isSetSort(null)).toBe(false);
  });
});
