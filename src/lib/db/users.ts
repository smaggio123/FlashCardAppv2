import "server-only";
import { db } from "./client";

/** Emails are stored and compared trimmed and lowercased. */
export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

/**
 * Looks up a user for sign-in, including the password hash. Only the
 * sign-in code should call this; everything else gets the user's ID from the
 * session.
 */
export function findUserForSignIn(email: string) {
  return db.user.findUnique({
    where: { email: normalizeEmail(email) },
    select: { id: true, email: true, name: true, passwordHash: true },
  });
}
