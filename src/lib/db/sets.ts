import "server-only";
import { db } from "./client";
import { ownedWrite } from "./errors";
import { assertFolderOwner } from "./folders";
import type { PairInput } from "./pairs";

/** Every set the user owns, across all folders, newest first. */
export function listSets(userId: string) {
  return db.set.findMany({
    where: { folder: { userId } },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      updatedAt: true,
      folder: { select: { id: true, name: true } },
      _count: { select: { pairs: true } },
    },
  });
}

/** One set with its folder and pairs in order, or null if it isn't the user's. */
export function getSet(userId: string, setId: string) {
  return db.set.findFirst({
    where: { id: setId, folder: { userId } },
    select: {
      id: true,
      title: true,
      folder: { select: { id: true, name: true } },
      pairs: {
        orderBy: { position: "asc" },
        select: { id: true, term: true, definition: true, position: true },
      },
    },
  });
}

/** Creates a set in one of the user's folders, with optional starting pairs. */
export async function createSet(
  userId: string,
  folderId: string,
  data: { title: string; pairs?: PairInput[] },
) {
  await assertFolderOwner(userId, folderId);
  return db.set.create({
    data: {
      title: data.title,
      folderId,
      pairs: {
        create: (data.pairs ?? []).map((pair, position) => ({
          term: pair.term,
          definition: pair.definition,
          position,
        })),
      },
    },
    select: { id: true, title: true, folderId: true },
  });
}

export function renameSet(userId: string, setId: string, title: string) {
  return ownedWrite("Set", () =>
    db.set.update({
      where: { id: setId, folder: { userId } },
      data: { title },
      select: { id: true, title: true },
    }),
  );
}

/** Moves a set to another folder. Both the set and the target must be the user's. */
export async function moveSet(
  userId: string,
  setId: string,
  targetFolderId: string,
) {
  await assertFolderOwner(userId, targetFolderId);
  return ownedWrite("Set", () =>
    db.set.update({
      where: { id: setId, folder: { userId } },
      data: { folderId: targetFolderId },
      select: { id: true, folderId: true },
    }),
  );
}

/** Deletes the set and, by cascade, its pairs. */
export async function deleteSet(userId: string, setId: string) {
  await ownedWrite("Set", () =>
    db.set.delete({ where: { id: setId, folder: { userId } } }),
  );
}
