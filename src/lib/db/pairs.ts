import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "./client";
import { NotFoundError, ownedWrite } from "./errors";

export type PairInput = {
  term: string;
  definition: string;
  /** Typed answers must match capitals / accents. Off unless given. */
  matchCase?: boolean;
  matchAccents?: boolean;
};

/** A row as saved by the editor: `id` is set for pairs that already exist. */
export type SavedPairInput = PairInput & { id?: string };

const pairSelect = {
  id: true,
  term: true,
  definition: true,
  position: true,
  matchCase: true,
  matchAccents: true,
} as const;

/**
 * Makes a set's stored pairs match the list: a pair whose id is in the set is
 * updated in place (so it keeps its id), one without is created, and stored
 * pairs not in the list are deleted. Positions become 0..n-1. Ids that aren't
 * this set's, or that appear twice, count as new pairs. The caller checks
 * ownership of the set.
 */
export async function savePairs(
  tx: Prisma.TransactionClient,
  setId: string,
  pairs: SavedPairInput[],
) {
  const stored = await tx.pair.findMany({
    where: { setId },
    select: pairSelect,
  });
  const unused = new Map(stored.map((pair) => [pair.id, pair]));
  const changed: (typeof stored)[number][] = [];
  const added: Prisma.PairCreateManyInput[] = [];

  for (const [position, pair] of pairs.entries()) {
    const { id, term, definition } = pair;
    const { matchCase = false, matchAccents = false } = pair;
    const data = { term, definition, matchCase, matchAccents, position };
    const old = id === undefined ? undefined : unused.get(id);
    if (!old) {
      added.push({ ...data, setId });
      continue;
    }
    unused.delete(old.id);
    if (
      old.term !== term ||
      old.definition !== definition ||
      old.matchCase !== matchCase ||
      old.matchAccents !== matchAccents ||
      old.position !== position
    ) {
      changed.push({ id: old.id, ...data });
    }
  }

  if (unused.size > 0) {
    await tx.pair.deleteMany({ where: { id: { in: [...unused.keys()] } } });
  }
  for (const { id, ...data } of changed) {
    await tx.pair.update({ where: { id }, data });
  }
  if (added.length > 0) await tx.pair.createMany({ data: added });
}

/**
 * Replaces all of a set's pairs with the given list, in order, with
 * positions 0..n-1 (see savePairs for which keep their ids). Runs in a transaction so readers never see a half-saved
 * set.
 */
export async function replacePairs(
  userId: string,
  setId: string,
  pairs: SavedPairInput[],
) {
  return db.$transaction(async (tx) => {
    const set = await tx.set.findFirst({
      where: { id: setId, folder: { userId } },
      select: { id: true },
    });
    if (!set) throw new NotFoundError("Set");

    await savePairs(tx, setId, pairs);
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

/**
 * Turns a typed-answer check on or off for one pair of a set, or for all of
 * them when no pair is given. Counts as an edit of the set, so the editor and
 * study pages pick up the change.
 */
export async function setAnswerChecks(
  userId: string,
  setId: string,
  checks: { matchCase?: boolean; matchAccents?: boolean },
  pairId?: string,
) {
  await db.$transaction(async (tx) => {
    const set = await tx.set.findFirst({
      where: { id: setId, folder: { userId } },
      select: { id: true },
    });
    if (!set) throw new NotFoundError("Set");

    const { count } = await tx.pair.updateMany({
      where: { setId, id: pairId },
      data: checks,
    });
    if (pairId !== undefined && count === 0) throw new NotFoundError("Pair");
    await tx.set.update({
      where: { id: setId },
      data: { updatedAt: new Date() },
    });
  });
}
