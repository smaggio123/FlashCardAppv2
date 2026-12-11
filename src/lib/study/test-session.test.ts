import { describe, expect, it } from "vitest";
import { startTestRun } from "./test-run";
import { type TestSession, testSessionReducer } from "./test-session";

const loading: TestSession = { ready: false, run: null };
const first = startTestRun([
  { type: "written", card: 0, answerWith: "term" },
  { type: "written", card: 1, answerWith: "term" },
]);
const other = startTestRun([{ type: "written", card: 1, answerWith: "term" }]);

describe("testSessionReducer", () => {
  it("restores a saved test once, without replacing one on screen", () => {
    const restored = testSessionReducer(loading, {
      type: "restore",
      run: first,
    });
    expect(restored).toEqual({ ready: true, run: first });
    expect(
      testSessionReducer(restored, { type: "restore", run: other }).run,
    ).toBe(first);
  });

  it("starts and cancels tests", () => {
    const started = testSessionReducer(loading, { type: "start", run: first });
    expect(started.run).toBe(first);
    expect(testSessionReducer(started, { type: "exit" }).run).toBeNull();
  });

  it("passes the rest on to the test", () => {
    const started = testSessionReducer(loading, { type: "start", run: first });
    expect(testSessionReducer(started, { type: "next" }).run?.position).toBe(1);
    expect(testSessionReducer(started, { type: "previous" })).toBe(started);
    expect(testSessionReducer(loading, { type: "finish" })).toBe(loading);
  });
});
