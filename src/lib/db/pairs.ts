import "server-only";
import { db } from "./client";
import { NotFoundError, ownedWrite } from "./errors";

export type PairInput = { term: string; definition: string };

const pairSelect = {
  id: true,
  term: true,
  definition: true,
  position: true,
} as const;

/**
 * Replaces all of a set's pairs with the given list, in order. This is what
 * the set editor saves: the list on screen becomes the stored list, with
 * positions 0..n-1. Runs in a transaction so readers never see a half-saved
 * set.
 */
export async function replacePairs(
  userId: string,
  setId: string,
  pairs: PairInput[],
) {
  return db.$transaction(async (tx) => {
    const set = await tx.set.findFirst({
      where: { id: setId, folder: { userId } },
      select: { id: true },
    });
    if (!set) throw new NotFoundError("Set");

    await tx.pair.deleteMany({ where: { setId } });
    await tx.pair.createMany({
      data: pairs.map((pair, position) => ({
        term: pair.term,
        definition: pair.definition,
        position,
        setId,
      })),
    });
    // Touch the set so "recently edited" sorting picks it up.
    await tx.set.update({
      where: { id: setId },
      data: { updatedAt: new Date() },
    });

    return tx.pair.findMany({
      where: { setId },
      orderBy: { position: "asc" },
      select: pairSelect,
    });
  });
}

/** Appends one pair to the end of a set. */
export async function addPair(userId: string, setId: string, pair: PairInput) {
  return db.$transaction(async (tx) => {
    const set = await tx.set.findFirst({
      where: { id: setId, folder: { userId } },
      select: { id: true },
    });
    if (!set) throw new NotFoundError("Set");

    const last = await tx.pair.findFirst({
      where: { setId },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    return tx.pair.create({
      data: { ...pair, setId, position: (last?.position ?? -1) + 1 },
      select: pairSelect,
    });
  });
}

export function updatePair(
  userId: string,
  pairId: string,
  data: Partial<PairInput>,
) {
  return ownedWrite("Pair", () =>
    db.pair.update({
      where: { id: pairId, set: { folder: { userId } } },
      data: { term: data.term, definition: data.definition },
      select: pairSelect,
    }),
  );
}

export async function deletePair(userId: string, pairId: string) {
  await ownedWrite("Pair", () =>
    db.pair.delete({ where: { id: pairId, set: { folder: { userId } } } }),
  );
}
