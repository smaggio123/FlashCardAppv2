// Seeds a demo user with two folders of flashcard sets.
// Safe to run repeatedly: the demo user is upserted and their folders
// (and, by cascade, sets and pairs) are replaced on every run.
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/auth/password";

const DEMO_EMAIL = "demo@example.com";
const DEMO_PASSWORD = "demo-password";

type SeedSet = { title: string; pairs: [term: string, definition: string][] };

const DEMO_FOLDERS: { name: string; sets: SeedSet[] }[] = [
  {
    name: "Languages",
    sets: [
      {
        title: "French basics",
        pairs: [
          ["Bonjour", "Hello"],
          ["Merci", "Thank you"],
          ["Au revoir", "Goodbye"],
          ["S'il vous plaît", "Please"],
          ["Oui", "Yes"],
        ],
      },
      {
        title: "Spanish numbers",
        pairs: [
          ["Uno", "One"],
          ["Dos", "Two"],
          ["Tres", "Three"],
          ["Cuatro", "Four"],
        ],
      },
    ],
  },
  {
    name: "Science",
    sets: [
      {
        title: "Chemical elements",
        pairs: [
          ["H", "Hydrogen"],
          ["He", "Helium"],
          ["O", "Oxygen"],
          ["Fe", "Iron"],
          ["Au", "Gold"],
          ["Na", "Sodium"],
        ],
      },
    ],
  },
];

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  const passwordHash = await hashPassword(DEMO_PASSWORD);

  await prisma.$transaction(async (tx) => {
    const user = await tx.user.upsert({
      where: { email: DEMO_EMAIL },
      update: { name: "Demo User", passwordHash },
      create: { email: DEMO_EMAIL, name: "Demo User", passwordHash },
    });

    await tx.folder.deleteMany({ where: { userId: user.id } });

    for (const folder of DEMO_FOLDERS) {
      await tx.folder.create({
        data: {
          name: folder.name,
          userId: user.id,
          sets: {
            create: folder.sets.map((set) => ({
              title: set.title,
              pairs: {
                create: set.pairs.map(([term, definition], position) => ({
                  term,
                  definition,
                  position,
                })),
              },
            })),
          },
        },
      });
    }
  });

  const sets = DEMO_FOLDERS.flatMap((folder) => folder.sets);
  const pairs = sets.reduce((total, set) => total + set.pairs.length, 0);
  console.log(
    `Seeded ${DEMO_EMAIL} with ${DEMO_FOLDERS.length} folders, ${sets.length} sets, ${pairs} pairs.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
