import {
  type TestRunAction,
  type TestRunState,
  testRunReducer,
} from "./test-run";

/**
 * Test mode as a whole: the setup screen (`run` is null) or a test, which
 * may be finished and showing its results. `ready` is false until the
 * browser has been checked for a saved test.
 */
export type TestSession = { ready: boolean; run: TestRunState | null };

export type TestSessionAction =
  | TestRunAction
  /** What was saved in the browser, if anything. */
  | { type: "restore"; run: TestRunState | null }
  | { type: "start"; run: TestRunState }
  /** Back to the setup screen: cancels a test, or leaves its results. */
  | { type: "exit" };

export function testSessionReducer(
  session: TestSession,
  action: TestSessionAction,
): TestSession {
  switch (action.type) {
    case "restore":
      // A test already on screen wins over what was saved.
      return { ready: true, run: session.run ?? action.run };
    case "start":
      return { ready: true, run: action.run };
    case "exit":
      return { ready: true, run: null };
    default: {
      if (!session.run) return session;
      const run = testRunReducer(session.run, action);
      return run === session.run ? session : { ...session, run };
    }
  }
}
