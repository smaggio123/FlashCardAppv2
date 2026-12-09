import { describe, expect, it } from "vitest";
import { FOLDER_NAME_MAX_LENGTH, folderNameSchema } from "./schemas";

describe("folderNameSchema", () => {
  it("trims the name", () => {
    expect(folderNameSchema.parse("  History  ")).toBe("History");
  });

  it.each(["", "   "])("rejects a blank name (%j)", (name) => {
    const result = folderNameSchema.safeParse(name);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe("Enter a folder name.");
  });

  it("allows names up to the limit, counted after trimming", () => {
    const longest = "a".repeat(FOLDER_NAME_MAX_LENGTH);
    expect(folderNameSchema.parse(` ${longest} `)).toBe(longest);
    expect(folderNameSchema.safeParse(`${longest}a`).success).toBe(false);
  });
});
