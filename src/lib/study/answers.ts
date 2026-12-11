/**
 * How typed answers are compared, shared by every mode that checks one
 * (Learn, Written, Copy Area and Test).
 *
 * Whitespace at either end, or how much of it is between words, never
 * matters. Capitals and accents only matter when the pair asks for it
 * (both are off by default). Punctuation and spelling always do. Unicode
 * is normalized first, so an accented letter typed as one character or as
 * letter + accent mark compares equal.
 */
export type AnswerChecks = { matchCase?: boolean; matchAccents?: boolean };

// Only accents on Latin and Greek letters: in other scripts a combining mark
// can make a different sound or letter altogether.
const ACCENTS =
  /(?<=[\p{Script=Latin}\p{Script=Greek}]\p{M}*)[\u0300-\u036f]/gu;

export function normalizeAnswer(text: string, checks: AnswerChecks = {}) {
  let result = text.trim().replace(/\s+/g, " ").normalize("NFD");
  if (!checks.matchAccents) result = result.replace(ACCENTS, "");
  if (!checks.matchCase) result = result.toLowerCase();
  return result.normalize("NFC");
}

/** Whether the typed answer matches the expected one (see above). */
export function isCorrectAnswer(
  typed: string,
  expected: string,
  checks: AnswerChecks = {},
) {
  const answer = normalizeAnswer(typed, checks);
  return answer !== "" && answer === normalizeAnswer(expected, checks);
}

/**
 * The accented and other special Latin letters used in any of these answers,
 * for the on-screen keys under an answer box. Taken from the whole set, so
 * the keys don't give away the current answer.
 */
export function specialLetters(answers: string[]) {
  const found = answers
    .join("")
    .normalize("NFC")
    .toLowerCase()
    .match(/(?![a-z])\p{Script=Latin}|[¿¡]/gu);
  return [...new Set(found)].sort((a, b) => a.localeCompare(b));
}
