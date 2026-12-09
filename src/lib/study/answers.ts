/**
 * How typed answers are compared, shared by every mode that checks one
 * (Learn now; Written, Copy Area and Test later).
 *
 * Case doesn't matter, and neither does whitespace at either end or how
 * much of it is between words. Everything else does: accents, punctuation
 * and spelling. Unicode is normalized first, so an accented letter typed
 * as one character or as letter + accent mark compares equal.
 */
export function normalizeAnswer(text: string) {
  return text.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

/** Whether the typed answer matches the expected one (see above). */
export function isCorrectAnswer(typed: string, expected: string) {
  const answer = normalizeAnswer(typed);
  return answer !== "" && answer === normalizeAnswer(expected);
}
