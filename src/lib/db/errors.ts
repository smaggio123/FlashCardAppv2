import { Prisma } from "@/generated/prisma/client";

/**
 * Thrown when a record does not exist or belongs to another user. The two
 * cases are deliberately indistinguishable so callers can't probe for other
 * users' IDs.
 */
export class NotFoundError extends Error {
  /** Which kind of record was missing, e.g. "Set" or "Folder". */
  readonly what: string;

  constructor(what: string) {
    super(`${what} not found`);
    this.name = "NotFoundError";
    this.what = what;
  }
}

/**
 * Runs a write that targets one record by a where clause that includes the
 * owner check. Prisma throws P2025 when no record matches; we turn that into
 * a NotFoundError.
 */
export async function ownedWrite<T>(
  what: string,
  write: () => Promise<T>,
): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw new NotFoundError(what);
    }
    throw error;
  }
}

/** Thrown when the user already has a folder with this name (any case). */
export class DuplicateNameError extends Error {
  constructor() {
    super("Name already in use");
    this.name = "DuplicateNameError";
  }
}

/** Turns a unique-constraint failure from `write` into DuplicateNameError. */
export async function uniqueName<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new DuplicateNameError();
    }
    throw error;
  }
}

/** Thrown on an attempt to delete the folder every account starts with. */
export class DefaultFolderError extends Error {
  constructor() {
    super("The default folder can't be deleted");
    this.name = "DefaultFolderError";
  }
}

/** Thrown when a folder holds sets the caller didn't know about. */
export class FolderChangedError extends Error {
  constructor() {
    super("The folder has sets that weren't accounted for");
    this.name = "FolderChangedError";
  }
}
