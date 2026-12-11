"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  deleteUser,
  getPasswordHash,
  updateName,
  updatePassword,
} from "@/lib/db/users";
import { TRY_AGAIN, logFailure } from "@/lib/failure";
import { refreshLibrary } from "@/lib/library/refresh";
import { hashPassword, verifyPassword } from "./password";
import { LIMITS, TOO_MANY, rateLimiter } from "./rate-limit";
import { SESSION_COOKIES } from "./route-access";
import {
  accountNameSchema,
  changePasswordSchema,
  fieldErrors,
  type FieldErrors,
} from "./schemas";
import { requireUser } from "./session";

export type AccountFormState =
  { errors?: FieldErrors; saved?: string } | undefined;

const text = (formData: FormData, field: string) => {
  const value = formData.get(field);
  return typeof value === "string" ? value : "";
};

export async function changeNameAction(
  _previous: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  const user = await requireUser("/account");
  const parsed = accountNameSchema.safeParse({ name: text(formData, "name") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  try {
    await updateName(user.id, parsed.data.name);
  } catch (error) {
    logFailure("updateName", error);
    return { errors: { form: TRY_AGAIN } };
  }
  refreshLibrary();
  return { saved: "Name saved." };
}

/**
 * Checks the current password before a sensitive change, with a limit on
 * wrong guesses. Returns what's wrong, or nothing.
 */
async function checkPassword(userId: string, password: string) {
  const key = `password:${userId}`;
  if (!rateLimiter.take([[key, LIMITS.password]])) return TOO_MANY;
  if (!(await verifyPassword(password, await getPasswordHash(userId)))) {
    return "That isn't your current password.";
  }
  rateLimiter.reset(key);
}

export async function changePasswordAction(
  _previous: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  const user = await requireUser("/account");
  const parsed = changePasswordSchema.safeParse({
    currentPassword: text(formData, "currentPassword"),
    password: text(formData, "password"),
    confirmPassword: text(formData, "confirmPassword"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  try {
    const wrong = await checkPassword(user.id, parsed.data.currentPassword);
    if (wrong) return { errors: { currentPassword: wrong } };
    const jar = await cookies();
    const token = SESSION_COOKIES.map((name) => jar.get(name)?.value).find(
      Boolean,
    );
    await updatePassword(
      user.id,
      await hashPassword(parsed.data.password),
      token ?? "",
    );
  } catch (error) {
    logFailure("changePassword", error);
    return { errors: { form: TRY_AGAIN } };
  }
  return { saved: "Password changed. Other devices have been signed out." };
}

export async function deleteAccountAction(
  _previous: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  const user = await requireUser("/account");
  try {
    const wrong = await checkPassword(user.id, text(formData, "password"));
    if (wrong) return { errors: { password: wrong } };
    await deleteUser(user.id);
  } catch (error) {
    logFailure("deleteUser", error);
    return { errors: { form: TRY_AGAIN } };
  }
  // The session row went with the account; drop its cookie too.
  const jar = await cookies();
  for (const name of SESSION_COOKIES) {
    if (!jar.has(name)) continue;
    jar.set(name, "", {
      maxAge: 0,
      path: "/",
      secure: name.startsWith("__Secure-"),
    });
  }
  redirect("/signup");
}
