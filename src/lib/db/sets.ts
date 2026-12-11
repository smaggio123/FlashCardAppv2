import "server-only";
import { cache } from "react";
import { db } from "./client";
import { NotFoundError, ownedWrite } from "./errors";
import { assertFolderOwner } from "./folders";
import { savePairs, type PairInput, type SavedPairInput } from "./pairs";

/** Every set the user owns, across all folders, last opened first. */
export function listSets(userId: string) {
  return db.set.findMany({
    where: { folder: { userId } },
    orderBy: [{ lastOpenedAt: "desc" }, { updatedAt: "desc" }],
    select: {
      id: true,
      title: true,
      updatedAt: true,
      lastOpenedAt: true,
      folder: { select: { id: true, name: true } },
      _count: { select: { pairs: true } },
    },
  });
}

/**
 * One set with its folder and pairs in order, or null if it isn't the
 * user's. Cached per request: a page and its metadata can both ask for it.
 */
export const getSet = cache((userId: string, setId: string) => {
  return db.set.findFirst({
    where: { id: setId, folder: { userId } },
    select: {
      id: true,
      title: true,
      updatedAt: true,
      folder: { select: { id: true, name: true } },
      pairs: {
        orderBy: { position: "asc" },
        select: {
          id: true,
          term: true,
          definition: true,
          position: true,
          matchCase: true,
          matchAccents: true,
        },
      },
    },
  });
});

/**
 * Records that the owner has just opened the set; does nothing for anyone
 * else's. Plain SQL so that `updatedAt` stays put: it means the content
 * changed, and the editor and study modes start afresh when it does.
 */
export async function markSetOpened(userId: string, setId: string) {
  await db.$executeRaw`
    UPDATE sets SET "lastOpenedAt" = (now() AT TIME ZONE 'UTC')
    FROM folders
    WHERE sets.id = ${setId}
      AND folders.id = sets."folderId"
      AND folders."userId" = ${userId}`;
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
          matchCase: pair.matchCase,
          matchAccents: pair.matchAccents,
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

/**
 * Deletes the set and, by cascade, its pairs. Returns the folder it was in.
 */
export function deleteSet(userId: string, setId: string) {
  return ownedWrite("Set", () =>
    db.set.delete({
      where: { id: setId, folder: { userId } },
      select: { folderId: true },
    }),
  );
}

/**
 * Saves the set editor: title, folder and the full list of pairs, in order,
 * in one transaction. The stored pairs are made to match the ones on screen
 * (existing pairs keep their ids; see savePairs). Both the set and the target folder must be the user's.
 */
export async function updateSet(
  userId: string,
  setId: string,
  data: { title: string; folderId: string; pairs: SavedPairInput[] },
) {
  return db.$transaction(async (tx) => {
    const set = await tx.set.findFirst({
      where: { id: setId, folder: { userId } },
      select: { id: true },
    });
    if (!set) throw new NotFoundError("Set");
    const folder = await tx.folder.findFirst({
      where: { id: data.folderId, userId },
      select: { id: true },
    });
    if (!folder) throw new NotFoundError("Folder");

    await savePairs(tx, setId, data.pairs);
    // Always bumps updatedAt, so the set moves up in "All sets".
    return tx.set.update({
      where: { id: setId },
      data: { title: data.title, folderId: data.folderId },
      select: { id: true, title: true, folderId: true },
    });
  });
}
