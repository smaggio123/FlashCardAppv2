import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils";

// Placeholder unit test (plan step 0.3). Proves Vitest and the @/ alias work.
describe("cn", () => {
  it("joins class names and drops falsy values", () => {
    expect(cn("a", false && "b", "c")).toBe("a c");
  });

  it("lets later Tailwind classes win over earlier ones", () => {
    expect(cn("p-2", "p-4")).toBe("p-4");
  });
});
