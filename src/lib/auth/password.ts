// Password hashing. Not marked server-only because the seed script (run by
// tsx outside Next.js) uses it too; nothing here is secret.
import bcrypt from "bcryptjs";

const COST = 12;

// A real bcrypt hash of a random string. Comparing against it when the email
// isn't found makes a failed sign-in take the same time either way, so
// response timing doesn't reveal which emails have accounts.
const DUMMY_HASH =
  "$2b$12$58XUWJjdzDvRdxBzNcfbouIxUdMADyULEw051RLRatqBaVoYxOXS6";

export function hashPassword(password: string) {
  return bcrypt.hash(password, COST);
}

/** Checks a password. Pass `null` as the hash when the user wasn't found. */
export async function verifyPassword(password: string, hash: string | null) {
  const matches = await bcrypt.compare(password, hash ?? DUMMY_HASH);
  return hash !== null && matches;
}
