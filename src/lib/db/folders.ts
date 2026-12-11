import "server-only";
import { cache } from "react";
import { db } from "./client";
import {
  DefaultFolderError,
  FolderChangedError,
  NotFoundError,
  ownedWrite,
  uniqueName,
} from "./errors";

/**
 * All of the user's folders, alphabetically, each with its sets' titles (the
 * folder menus list them). Cached per request: the sidebar and the page both
 * need it.
 */
export const listFolders = cache((userId: string) => {
  return db.folder.findMany({
    where: { userId },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      isDefault: true,
      sets: { orderBy: { title: "asc" }, select: { id: true, title: true } },
    },
  });
});

/** One folder with its sets, or null if it isn't the user's. */
export function getFolder(userId: string, folderId: string) {
  return db.folder.findFirst({
    where: { id: folderId, userId },
    select: {
      id: true,
      name: true,
      isDefault: true,
      sets: {
        orderBy: { title: "asc" },
        select: {
          id: true,
          title: true,
          updatedAt: true,
          lastOpenedAt: true,
          isPublic: true,
          shareToken: true,
          _count: { select: { pairs: true } },
        },
      },
    },
  });
}

export function createFolder(userId: string, data: { name: string }) {
  return uniqueName(() =>
    db.folder.create({
      data: { name: data.name, userId },
      select: { id: true, name: true },
    }),
  );
}

export function renameFolder(userId: string, folderId: string, name: string) {
  return uniqueName(() =>
    ownedWrite("Folder", () =>
      db.folder.update({
        where: { id: folderId, userId },
        data: { name },
        select: { id: true, name: true },
      }),
    ),
  );
}

/** For each set: the folder to move it to, or null to delete it. */
export type SetChoices = Record<string, string | null>;

/**
 * Deletes the folder, first moving the sets that `choices` says to keep; the
 * rest go with it (and their pairs). Every set in the folder must be listed,
 * so one added since the caller looked is never deleted unseen: that throws
 * FolderChangedError. Listed sets that have since left the folder are ignored.
 * The default folder is refused. All or nothing.
 */
export async function deleteFolder(
  userId: string,
  folderId: string,
  choices: SetChoices,
) {
  await db.$transaction(async (tx) => {
    const folder = await tx.folder.findFirst({
      where: { id: folderId, userId },
      select: { isDefault: true, sets: { select: { id: true } } },
    });
    if (!folder) throw new NotFoundError("Folder");
    if (folder.isDefault) throw new DefaultFolderError();

    const moves = new Map<string, string[]>();
    for (const { id } of folder.sets) {
      if (!Object.hasOwn(choices, id)) throw new FolderChangedError();
      const target = choices[id];
      if (target === null) continue;
      moves.set(target, [...(moves.get(target) ?? []), id]);
    }
    for (const [target, ids] of moves) {
      const found = await tx.folder.findFirst({
        where: { id: target, userId },
        select: { id: true },
      });
      if (!found || target === folderId) {
        throw new NotFoundError("Target folder");
      }
      await tx.set.updateMany({
        where: { id: { in: ids }, folderId },
        data: { folderId: target },
      });
    }
    await tx.folder.delete({ where: { id: folderId } });
  });
}

/** Throws NotFoundError unless the folder belongs to the user. */
export async function assertFolderOwner(userId: string, folderId: string) {
  const folder = await db.folder.findFirst({
    where: { id: folderId, userId },
    select: { id: true },
  });
  if (!folder) throw new NotFoundError("Folder");
}
