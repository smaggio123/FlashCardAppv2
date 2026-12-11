import {
  type TestRunAction,
  type TestRunState,
  testRunReducer,
} from "./test-run";

/**
 * Test mode as a whole: the setup screen (`run` is null) or a test, which
 * may be finished and showing its results.
 */
export type TestSession = { run: TestRunState | null };

export type TestSessionAction =
  | TestRunAction
  | { type: "start"; run: TestRunState }
  /** Back to the setup screen: cancels a test, or leaves its results. */
  | { type: "exit" }
  /** The page was left: a test under way is thrown away, results stay. */
  | { type: "abandon" };

export function testSessionReducer(
  session: TestSession,
  action: TestSessionAction,
): TestSession {
  switch (action.type) {
    case "start":
      return { run: action.run };
    case "exit":
      return { run: null };
    case "abandon":
      return session.run && !session.run.finished ? { run: null } : session;
    default: {
      if (!session.run) return session;
      const run = testRunReducer(session.run, action);
      return run === session.run ? session : { run };
    }
  }
}
