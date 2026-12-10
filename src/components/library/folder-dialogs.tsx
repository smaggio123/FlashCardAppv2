"use client";

import { FolderPlus, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  createFolderAction,
  deleteFolderAction,
  renameFolderAction,
} from "@/lib/library/folder-actions";
import { FOLDER_NAME_MAX_LENGTH } from "@/lib/library/schemas";
import { ActionError, CancelButton, NameForm } from "./name-form";

type Folder = {
  id: string;
  name: string;
  isDefault: boolean;
  sets: { id: string; title: string }[];
};
type OtherFolder = { id: string; name: string; isDefault: boolean };

/** The `<select>` value meaning "delete this set". Folder ids are never "". */
const DELETE = "";

/**
 * Button that creates a folder. By default it then opens it; pass
 * `onCreated` to do something else with it.
 */
export function NewFolderButton({
  onCreated,
}: {
  onCreated?: (folderId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={<Button type="button" variant="outline" size="sm" />}
      >
        <FolderPlus aria-hidden /> New folder
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New folder</DialogTitle>
          <DialogDescription>Group related sets together.</DialogDescription>
        </DialogHeader>
        <NameForm
          action={createFolderAction}
          label="Folder name"
          maxLength={FOLDER_NAME_MAX_LENGTH}
          submitLabel="Create folder"
          pendingLabel="Creating…"
          onSuccess={(folderId) => {
            setOpen(false);
            if (onCreated) onCreated(folderId);
            else router.push(`/library/folders/${folderId}`);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

/**
 * A folder's "…" menu with Rename and Delete, used in the sidebar and beside
 * the folder page's heading.
 */
export function FolderActions({
  folder,
  otherFolders,
  label = `Actions for folder ${folder.name}`,
  size = "icon",
  leaveOnDelete = true,
}: {
  folder: Folder;
  /** Where its sets can be moved if it's deleted. */
  otherFolders: OtherFolder[];
  /** The menu button's accessible name. */
  label?: string;
  size?: "icon" | "icon-sm";
  /** Go to All sets after deleting: true when that folder is on screen. */
  leaveOnDelete?: boolean;
}) {
  const [dialog, setDialog] = useState<"rename" | "delete" | null>(null);
  const close = () => setDialog(null);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size={size}
              className="shrink-0"
              aria-label={label}
            />
          }
        >
          <MoreHorizontal aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-40">
          <DropdownMenuItem onClick={() => setDialog("rename")}>
            <Pencil aria-hidden /> Rename
          </DropdownMenuItem>
          {folder.isDefault ? null : (
            <DropdownMenuItem
              variant="destructive"
              onClick={() => setDialog("delete")}
            >
              <Trash2 aria-hidden /> Delete
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog
        open={dialog === "rename"}
        onOpenChange={(open) => !open && close()}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename folder</DialogTitle>
          </DialogHeader>
          <NameForm
            action={renameFolderAction}
            id={folder.id}
            label="Folder name"
            maxLength={FOLDER_NAME_MAX_LENGTH}
            initialName={folder.name}
            submitLabel="Save"
            pendingLabel="Saving…"
            onSuccess={close}
          />
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialog === "delete"}
        onOpenChange={(open) => !open && close()}
      >
        <DialogContent className="max-h-[calc(100dvh-2rem)] grid-cols-1 overflow-y-auto">
          <DeleteFolderConfirmation
            folder={folder}
            otherFolders={otherFolders}
            leaveOnDelete={leaveOnDelete}
            onDeleted={close}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

function DeleteFolderConfirmation({
  folder,
  otherFolders,
  leaveOnDelete,
  onDeleted,
}: {
  folder: Folder;
  otherFolders: OtherFolder[];
  leaveOnDelete: boolean;
  onDeleted: () => void;
}) {
  const id = useId();
  // Sets are kept unless chosen otherwise: they start on the default folder,
  // or failing that the first other one.
  const keep =
    (otherFolders.find((other) => other.isDefault) ?? otherFolders[0])?.id ??
    DELETE;
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const choiceFor = (setId: string) => {
    const choice = chosen[setId];
    const stillThere =
      choice === DELETE || otherFolders.some((other) => other.id === choice);
    return stillThere ? choice : keep;
  };
  const deleting = folder.sets.filter((set) => choiceFor(set.id) === DELETE);
  const moving = folder.sets.length - deleting.length;

  const [state, formAction, pending] = useActionState(async () => {
    const choices = Object.fromEntries(
      folder.sets.map((set) => [set.id, choiceFor(set.id) || null]),
    );
    const result = await deleteFolderAction(folder.id, leaveOnDelete, choices);
    if (!result?.error) onDeleted();
    return result;
  }, undefined);
  const count = (n: number) => (n === 1 ? "1 set" : `${n} sets`);

  return (
    <form action={formAction} className="grid grid-cols-1 gap-4">
      <DialogHeader>
        <DialogTitle className="wrap-anywhere">
          Delete “{folder.name}”?
        </DialogTitle>
        <DialogDescription>
          {folder.sets.length === 0
            ? "The folder is empty. This can't be undone."
            : "Choose what happens to each set in it. A deleted set loses all of its terms, and this can't be undone."}
        </DialogDescription>
      </DialogHeader>

      {folder.sets.length > 0 ? (
        <>
          <ul
            aria-label="Sets in this folder"
            className="grid max-h-[45dvh] grid-cols-1 gap-3 overflow-y-auto p-1"
          >
            {folder.sets.map((set) => (
              <li
                key={set.id}
                className="grid grid-cols-1 items-center gap-1 sm:grid-cols-[minmax(0,1fr)_11rem] sm:gap-3"
              >
                <Link
                  href={`/sets/${set.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  prefetch={false}
                  className="font-medium wrap-anywhere underline underline-offset-3"
                >
                  {set.title}
                  <span className="sr-only"> (opens in a new tab)</span>
                </Link>
                <label htmlFor={`${id}-${set.id}`} className="sr-only">
                  What to do with {set.title}
                </label>
                <select
                  id={`${id}-${set.id}`}
                  value={choiceFor(set.id)}
                  onChange={(event) => {
                    const { value } = event.target;
                    setChosen((now) => ({ ...now, [set.id]: value }));
                  }}
                  className="h-8 w-full min-w-0 rounded-lg border border-input bg-background px-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
                >
                  {otherFolders.map((other) => (
                    <option key={other.id} value={other.id}>
                      Move to {other.name}
                    </option>
                  ))}
                  <option value={DELETE}>Delete set</option>
                </select>
              </li>
            ))}
          </ul>
          <p role="status" className="text-sm text-muted-foreground">
            {[
              moving > 0 ? `${count(moving)} will be moved` : null,
              deleting.length > 0
                ? `${count(deleting.length)} will be deleted`
                : null,
            ]
              .filter(Boolean)
              .join(", ")}
            .
            {otherFolders.length === 0
              ? " To keep a set, first make another folder to move it to."
              : null}
          </p>
        </>
      ) : null}

      <ActionError state={state} />
      <DialogFooter>
        <CancelButton />
        <Button type="submit" variant="destructive" disabled={pending}>
          {pending ? "Deleting…" : "Delete folder"}
        </Button>
      </DialogFooter>
    </form>
  );
}
