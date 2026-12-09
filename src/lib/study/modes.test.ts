import { describe, expect, it } from "vitest";
import { STUDY_MODES, findStudyMode, studyModeHref } from "./modes";

describe("study modes", () => {
  it("are the six from the plan, in overview order", () => {
    expect(STUDY_MODES.map((mode) => mode.name)).toEqual([
      "Flashcards",
      "Learn",
      "Copy Area",
      "Written",
      "Matching",
      "Test",
    ]);
  });

  it("have unique, URL-safe slugs", () => {
    const slugs = STUDY_MODES.map((mode) => mode.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });

  it("each link to /sets/[setId]/study/[mode]", () => {
    expect(studyModeHref("abc123", "copy-area")).toBe(
      "/sets/abc123/study/copy-area",
    );
  });

  it("are found by slug, and unknown slugs are not", () => {
    expect(findStudyMode("matching")?.name).toBe("Matching");
    expect(findStudyMode("Matching")).toBeUndefined();
    expect(findStudyMode("quiz")).toBeUndefined();
  });
});
