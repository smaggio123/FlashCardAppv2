/** The two per-term answer checks, as the editor and set page label them. */
export const ANSWER_CHECKS = [
  { field: "matchCase", row: "Match case", all: "Match case on all terms" },
  {
    field: "matchAccents",
    row: "Match accents",
    all: "Match accents on all terms",
  },
] as const;

export type AnswerCheckField = (typeof ANSWER_CHECKS)[number]["field"];
