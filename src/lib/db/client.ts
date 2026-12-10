import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

function createClient() {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
}

// Reuse one client across hot reloads in development so we don't open a new
// connection pool every time a file changes. A client made before the last
// `prisma generate` is of the old class and doesn't know the new columns, so
// it isn't reused.
const globalForPrisma = globalThis as unknown as {
  prisma?: ReturnType<typeof createClient>;
};

export const db =
  globalForPrisma.prisma instanceof PrismaClient
    ? globalForPrisma.prisma
    : createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
