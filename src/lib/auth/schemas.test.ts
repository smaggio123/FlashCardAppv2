import { describe, expect, it } from "vitest";
import {
  fieldErrors,
  loginSchema,
  safeCallbackUrl,
  signUpSchema,
} from "./schemas";

const valid = {
  name: "Ada",
  email: "ada@example.com",
  password: "long enough",
  confirmPassword: "long enough",
};

function errorsFor(input: Record<string, string>) {
  const result = signUpSchema.safeParse(input);
  return result.success ? {} : fieldErrors(result.error);
}

describe("signUpSchema", () => {
  it("accepts a valid sign-up and normalizes it", () => {
    const result = signUpSchema.parse({
      ...valid,
      name: "  Ada  ",
      email: "  Ada@Example.COM ",
    });
    expect(result).toMatchObject({ name: "Ada", email: "ada@example.com" });
  });

  it("turns a blank name into null", () => {
    expect(signUpSchema.parse({ ...valid, name: "   " }).name).toBeNull();
  });

  it("rejects a bad email", () => {
    expect(errorsFor({ ...valid, email: "not-an-email" }).email).toBe(
      "Enter a valid email address.",
    );
    expect(errorsFor({ ...valid, email: "" }).email).toBe("Enter your email.");
  });

  it("requires at least 8 characters", () => {
    const short = { ...valid, password: "1234567", confirmPassword: "1234567" };
    expect(errorsFor(short).password).toBe("Use at least 8 characters.");
    const ok = { ...valid, password: "12345678", confirmPassword: "12345678" };
    expect(errorsFor(ok)).toEqual({});
  });

  it("rejects passwords over bcrypt's 72-byte limit, counting bytes not characters", () => {
    const ascii72 = "a".repeat(72);
    expect(
      errorsFor({ ...valid, password: ascii72, confirmPassword: ascii72 }),
    ).toEqual({});

    const ascii73 = "a".repeat(73);
    expect(
      errorsFor({ ...valid, password: ascii73, confirmPassword: ascii73 })
        .password,
    ).toMatch(/too long/);

    // 25 emoji = 25 characters but 100 bytes.
    const emoji = "🙂".repeat(25);
    expect(
      errorsFor({ ...valid, password: emoji, confirmPassword: emoji }).password,
    ).toMatch(/too long/);
  });

  it("requires the passwords to match", () => {
    expect(
      errorsFor({ ...valid, confirmPassword: "something else" })
        .confirmPassword,
    ).toBe("Passwords don't match.");
  });
});

describe("loginSchema", () => {
  it("normalizes the email and requires a password", () => {
    expect(loginSchema.parse({ email: " A@B.co ", password: "x" }).email).toBe(
      "a@b.co",
    );
    expect(
      loginSchema.safeParse({ email: "a@b.co", password: "" }).success,
    ).toBe(false);
  });

  it("doesn't apply sign-up password rules", () => {
    expect(
      loginSchema.safeParse({ email: "a@b.co", password: "short" }).success,
    ).toBe(true);
  });
});

describe("safeCallbackUrl", () => {
  it.each(["/library", "/sets/abc?x=1", "/"])("allows %s", (url) => {
    expect(safeCallbackUrl(url)).toBe(url);
  });

  it.each([
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "javascript:alert(1)",
    "library",
    "",
  ])("rejects %s", (url) => {
    expect(safeCallbackUrl(url)).toBe("/library");
  });

  it("falls back for missing or non-string values", () => {
    expect(safeCallbackUrl(undefined)).toBe("/library");
    expect(safeCallbackUrl(["/a", "/b"])).toBe("/library");
  });
});
