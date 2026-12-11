import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { DEFAULT_FOLDER_NAME } from "@/lib/library/schemas";
import { db } from "./client";

export class EmailTakenError extends Error {
  constructor() {
    super("An account with that email already exists");
    this.name = "EmailTakenError";
  }
}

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

/**
 * Creates a user from an already-hashed password, with their default folder.
 * Throws EmailTakenError if
 * the email is in use. The unique index decides, so two sign-ups racing for
 * the same email can't both succeed.
 */
export async function createUser(data: {
  email: string;
  name: string | null;
  passwordHash: string;
}) {
  try {
    return await db.user.create({
      data: {
        ...data,
        email: normalizeEmail(data.email),
        folders: { create: { name: DEFAULT_FOLDER_NAME, isDefault: true } },
      },
      select: { id: true, email: true, name: true },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new EmailTakenError();
    }
    throw error;
  }
}

/** The user's saved Copy Area countdown length, or null for the default. */
export async function getCopyAreaSeconds(userId: string) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { copyAreaSeconds: true },
  });
  return user?.copyAreaSeconds ?? null;
}

export async function setCopyAreaSeconds(userId: string, seconds: number) {
  await db.user.updateMany({
    where: { id: userId },
    data: { copyAreaSeconds: seconds },
  });
}
