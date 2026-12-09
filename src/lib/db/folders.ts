import "server-only";
import { cache } from "react";
import { db } from "./client";
import {
  DefaultFolderError,
  NotFoundError,
  ownedWrite,
  uniqueName,
} from "./errors";

/**
 * All of the user's folders, alphabetically, with a count of their sets.
 * Cached per request: the sidebar and the page both need it.
 */
export const listFolders = cache((userId: string) => {
  return db.folder.findMany({
    where: { userId },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      isDefault: true,
      _count: { select: { sets: true } },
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

/**
 * Deletes the folder and, by cascade, its sets and their pairs. The default
 * folder is refused.
 */
export async function deleteFolder(userId: string, folderId: string) {
  const folder = await db.folder.findFirst({
    where: { id: folderId, userId },
    select: { isDefault: true },
  });
  if (folder?.isDefault) throw new DefaultFolderError();
  await ownedWrite("Folder", () =>
    db.folder.delete({ where: { id: folderId, userId } }),
  );
}

/** Throws NotFoundError unless the folder belongs to the user. */
export async function assertFolderOwner(userId: string, folderId: string) {
  const folder = await db.folder.findFirst({
    where: { id: folderId, userId },
    select: { id: true },
  });
  if (!folder) throw new NotFoundError("Folder");
}
