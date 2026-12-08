import { Prisma } from "@/generated/prisma/client";

/**
 * Thrown when a record does not exist or belongs to another user. The two
 * cases are deliberately indistinguishable so callers can't probe for other
 * users' IDs.
 */
export class NotFoundError extends Error {
  constructor(what: string) {
    super(`${what} not found`);
    this.name = "NotFoundError";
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
