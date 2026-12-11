"use server";

import { AuthError, CredentialsSignin } from "next-auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { signIn, signOut } from "@/auth";
import { createUser, EmailTakenError } from "@/lib/db/users";
import { TRY_AGAIN, logFailure } from "@/lib/failure";
import { hashPassword } from "./password";
import { LIMITS, TOO_MANY, clientAddress, rateLimiter } from "./rate-limit";
import {
  fieldErrors,
  loginSchema,
  safeCallbackUrl,
  signUpSchema,
  type FieldErrors,
} from "./schemas";

/**
 * What a form shows after a failed submit: per-field errors (`form` for
 * errors that aren't about one field) and the non-secret values to refill.
 * Passwords are never sent back.
 */
export type AuthFormState =
  | { errors: FieldErrors; values: { name?: string; email?: string } }
  | undefined;

function text(formData: FormData, field: string) {
  const value = formData.get(field);
  return typeof value === "string" ? value : "";
}

export async function signUpAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const values = {
    name: text(formData, "name"),
    email: text(formData, "email"),
  };
  const parsed = signUpSchema.safeParse({
    ...values,
    password: text(formData, "password"),
    confirmPassword: text(formData, "confirmPassword"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const { name, email, password } = parsed.data;
  const key = `signup:${clientAddress(await headers())}`;
  if (!rateLimiter.take([[key, LIMITS.signUpAddress]])) {
    return { errors: { form: TOO_MANY }, values };
  }
  try {
    await createUser({
      email,
      name,
      passwordHash: await hashPassword(password),
    });
  } catch (error) {
    if (error instanceof EmailTakenError) {
      return {
        errors: { email: "An account with this email already exists." },
        values,
      };
    }
    logFailure("createUser", error);
    return { errors: { form: TRY_AGAIN }, values };
  }

  rateLimiter.refund(key);

  // Sign the new user straight in. This goes through the same Auth.js
  // credentials check as the login form.
  await signIn("credentials", { email, password, redirect: false });
  redirect(safeCallbackUrl(formData.get("callbackUrl")));
}

export async function loginAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const values = { email: text(formData, "email") };
  const parsed = loginSchema.safeParse({
    ...values,
    password: text(formData, "password"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  try {
    await signIn("credentials", { ...parsed.data, redirect: false });
  } catch (error) {
    if (error instanceof CredentialsSignin && error.code === "rate_limited") {
      return { errors: { form: TOO_MANY }, values };
    }
    if (error instanceof AuthError) {
      // Same message for unknown email and wrong password, on purpose.
      return { errors: { form: "Wrong email or password." }, values };
    }
    logFailure("signIn", error);
    return { errors: { form: TRY_AGAIN }, values };
  }

  // redirect() works by throwing, so it stays outside the try block.
  redirect(safeCallbackUrl(formData.get("callbackUrl")));
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}
