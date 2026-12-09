import { describe, expect, it } from "vitest";
import {
  FOLDER_NAME_MAX_LENGTH,
  SET_TITLE_MAX_LENGTH,
  folderNameSchema,
  setTitleSchema,
} from "./schemas";

describe.each([
  {
    name: "folderNameSchema",
    schema: folderNameSchema,
    max: FOLDER_NAME_MAX_LENGTH,
    blankMessage: "Enter a folder name.",
  },
  {
    name: "setTitleSchema",
    schema: setTitleSchema,
    max: SET_TITLE_MAX_LENGTH,
    blankMessage: "Enter a title.",
  },
])("$name", ({ schema, max, blankMessage }) => {
  it("trims the value", () => {
    expect(schema.parse("  History  ")).toBe("History");
  });

  it.each(["", "   "])("rejects a blank value (%j)", (value) => {
    const result = schema.safeParse(value);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe(blankMessage);
  });

  it("allows values up to the limit, counted after trimming", () => {
    const longest = "a".repeat(max);
    expect(schema.parse(` ${longest} `)).toBe(longest);
    expect(schema.safeParse(`${longest}a`).success).toBe(false);
  });
});

it("caps folder names at 50 characters and set titles at 100", () => {
  expect(FOLDER_NAME_MAX_LENGTH).toBe(50);
  expect(SET_TITLE_MAX_LENGTH).toBe(100);
});
