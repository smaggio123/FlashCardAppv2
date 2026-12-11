import { describe, expect, it } from "vitest";
import { startTestRun } from "./test-run";
import { type TestSession, testSessionReducer } from "./test-session";

const setup: TestSession = { run: null };
const first = startTestRun([
  { type: "written", card: 0, answerWith: "term" },
  { type: "written", card: 1, answerWith: "term" },
]);

describe("testSessionReducer", () => {
  const started = testSessionReducer(setup, { type: "start", run: first });

  it("starts and cancels tests", () => {
    expect(started.run).toBe(first);
    expect(testSessionReducer(started, { type: "exit" }).run).toBeNull();
  });

  it("throws away a test under way when the page is left", () => {
    expect(testSessionReducer(started, { type: "abandon" }).run).toBeNull();
    const finished = testSessionReducer(started, { type: "finish" });
    expect(testSessionReducer(finished, { type: "abandon" })).toBe(finished);
    expect(testSessionReducer(setup, { type: "abandon" })).toBe(setup);
  });

  it("passes the rest on to the test", () => {
    expect(testSessionReducer(started, { type: "next" }).run?.position).toBe(1);
    expect(testSessionReducer(started, { type: "previous" })).toBe(started);
    expect(testSessionReducer(setup, { type: "finish" })).toBe(setup);
  });
});
