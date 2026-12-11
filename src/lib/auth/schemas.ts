// Validation for the sign-up and login forms. Shared by the server actions
// and the Auth.js credentials provider so both apply the same rules.
import { z } from "zod";

// bcrypt only looks at the first 72 bytes of a password, so anything longer
// would silently be treated as its first 72 bytes. Reject it instead.
const BCRYPT_MAX_BYTES = 72;
export const PASSWORD_MIN_LENGTH = 8;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Enter your email.")
  .max(254, "That email is too long.")
  .pipe(z.email("Enter a valid email address."));

const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters.`)
  .refine(
    (password) => new TextEncoder().encode(password).length <= BCRYPT_MAX_BYTES,
    "That password is too long (72 bytes maximum).",
  );

const nameSchema = z
  .string()
  .trim()
  .max(100, "Keep your name under 100 characters.")
  .transform((name) => name || null);

export const accountNameSchema = z.object({ name: nameSchema });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    password: newPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords don't match.",
  });

export const signUpSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: newPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords don't match.",
  });

// Login doesn't re-check password rules: a wrong password should just be
// "wrong", not a hint about what the rules are.
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password."),
});

export type SignUpInput = z.input<typeof signUpSchema>;
export type LoginInput = z.input<typeof loginSchema>;

/** Field name -> first error message, for showing under each input. */
export type FieldErrors = Partial<Record<string, string>>;

export function fieldErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? "form");
    errors[field] ??= issue.message;
  }
  return errors;
}

/**
 * Only allow redirects to paths on this site after login, so a crafted link
 * like /login?callbackUrl=https://evil.example can't bounce users elsewhere.
 */
export function safeCallbackUrl(value: unknown, fallback = "/library"): string {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  if (value.includes("\\")) return fallback;
  return value;
}
