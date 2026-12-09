/**
 * The study modes a set offers, in the order the overview page shows them.
 * Each one is a route under /sets/[setId]/study/[mode] (plan, Phase 5).
 * Test mode (Phase 6) lives at the same kind of route for consistency.
 */
export const STUDY_MODES = [
  {
    slug: "flashcards",
    name: "Flashcards",
    description: "Flip through cards one at a time.",
  },
  {
    slug: "learn",
    name: "Learn",
    description: "See the definition, type the term.",
  },
  {
    slug: "copy-area",
    name: "Copy Area",
    description: "Type the definition while it's hidden.",
  },
  {
    slug: "written",
    name: "Written",
    description: "Type answers, and copy out any you miss.",
  },
  {
    slug: "matching",
    name: "Matching",
    description: "Match terms to their definitions.",
  },
  {
    slug: "test",
    name: "Test",
    description: "A mixed quiz with a score at the end.",
  },
] as const;

export type StudyMode = (typeof STUDY_MODES)[number];
export type StudyModeSlug = StudyMode["slug"];

export function findStudyMode(slug: string): StudyMode | undefined {
  return STUDY_MODES.find((mode) => mode.slug === slug);
}

export function studyModeHref(setId: string, slug: StudyModeSlug) {
  return `/sets/${encodeURIComponent(setId)}/study/${slug}`;
}
