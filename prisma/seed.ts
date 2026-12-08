// Seeds a demo user with one folder, one set and a few pairs.
// Safe to run repeatedly: the demo user is upserted and their folders
// (and, by cascade, sets and pairs) are replaced on every run.
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";

const DEMO_EMAIL = "demo@example.com";
const DEMO_PASSWORD = "demo-password";

const DEMO_PAIRS = [
  { term: "Bonjour", definition: "Hello" },
  { term: "Merci", definition: "Thank you" },
  { term: "Au revoir", definition: "Goodbye" },
  { term: "S'il vous plaît", definition: "Please" },
  { term: "Oui", definition: "Yes" },
];

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  await prisma.$transaction(async (tx) => {
    const user = await tx.user.upsert({
      where: { email: DEMO_EMAIL },
      update: { name: "Demo User", passwordHash },
      create: { email: DEMO_EMAIL, name: "Demo User", passwordHash },
    });

    await tx.folder.deleteMany({ where: { userId: user.id } });

    await tx.folder.create({
      data: {
        name: "Languages",
        userId: user.id,
        sets: {
          create: {
            title: "French basics",
            pairs: {
              create: DEMO_PAIRS.map((pair, position) => ({
                ...pair,
                position,
              })),
            },
          },
        },
      },
    });
  });

  console.log(
    `Seeded ${DEMO_EMAIL} with 1 folder, 1 set, ${DEMO_PAIRS.length} pairs.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
