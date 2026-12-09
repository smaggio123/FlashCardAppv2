/**
 * What an action says when something unexpected fails (the database is
 * unreachable, say): the page stays usable and the user can try again. The
 * details go to the server log, not the screen.
 */
export const TRY_AGAIN = "Something went wrong. Please try again.";

export function logFailure(action: string, error: unknown) {
  console.error(`${action} failed:`, error);
}
