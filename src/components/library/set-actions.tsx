"use client";

import {
  FolderInput,
  MoreHorizontal,
  Pencil,
  Share2,
  SquarePen,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ActionResult } from "@/lib/library/form-state";
import { SET_TITLE_MAX_LENGTH } from "@/lib/library/schemas";
import {
  deleteSetAction,
  moveSetAction,
  renameSetAction,
} from "@/lib/library/set-actions";
import { ShareDialog } from "@/components/sets/share-dialog";
import { ActionError, CancelButton, NameForm } from "./name-form";

export type SetActionsSet = {
  id: string;
  title: string;
  folderId: string;
  pairCount: number;
  isPublic: boolean;
  shareToken: string | null;
};
export type FolderOption = { id: string; name: string };

type DialogName = "share" | "move" | "rename" | "delete";

/** A set row's "…" menu: edit, share, move to folder, rename, delete. */
export function SetActions({
  set,
  folders,
}: {
  set: SetActionsSet;
  folders: FolderOption[];
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<DialogName | null>(null);
  const close = () => setDialog(null);
  const dialogProps = (name: DialogName) => ({
    open: dialog === name,
    onOpenChange: (open: boolean) => {
      if (!open) close();
    },
  });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Actions for ${set.title}`}
            />
          }
        >
          <MoreHorizontal aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem onClick={() => router.push(`/sets/${set.id}/edit`)}>
            <SquarePen aria-hidden /> Edit
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setDialog("share")}>
            <Share2 aria-hidden /> Share
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setDialog("move")}>
            <FolderInput aria-hidden /> Move to folder
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setDialog("rename")}>
            <Pencil aria-hidden /> Rename
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onClick={() => setDialog("delete")}
          >
            <Trash2 aria-hidden /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ShareDialog set={set} {...dialogProps("share")} />

      <Dialog {...dialogProps("move")}>
        <DialogContent>
          <MoveSetForm set={set} folders={folders} onMoved={close} />
        </DialogContent>
      </Dialog>

      <Dialog {...dialogProps("rename")}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename set</DialogTitle>
          </DialogHeader>
          <NameForm
            action={renameSetAction}
            id={set.id}
            label="Title"
            maxLength={SET_TITLE_MAX_LENGTH}
            initialName={set.title}
            submitLabel="Save"
            pendingLabel="Saving…"
            onSuccess={close}
          />
        </DialogContent>
      </Dialog>

      <Dialog {...dialogProps("delete")}>
        <DialogContent>
          <DeleteSetConfirmation set={set} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function MoveSetForm({
  set,
  folders,
  onMoved,
}: {
  set: SetActionsSet;
  folders: FolderOption[];
  onMoved: () => void;
}) {
  const others = folders.filter((folder) => folder.id !== set.folderId);
  const current = folders.find((folder) => folder.id === set.folderId);
  const [state, formAction, pending] = useActionState(
    async (previous: ActionResult, formData: FormData) => {
      const result = await moveSetAction(set.id, previous, formData);
      if (!result) onMoved();
      return result;
    },
    undefined,
  );

  return (
    <form action={formAction} className="grid grid-cols-1 gap-4">
      <DialogHeader>
        <DialogTitle>Move “{set.title}”</DialogTitle>
        <DialogDescription>
          {current ? `Currently in ${current.name}.` : null}
        </DialogDescription>
      </DialogHeader>
      {others.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          There are no other folders yet. Create one with New folder in the
          sidebar.
        </p>
      ) : (
        <fieldset className="grid max-h-64 gap-1 overflow-y-auto">
          <legend className="sr-only">Folder</legend>
          {others.map((folder, index) => (
            <label
              key={folder.id}
              className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent has-checked:bg-accent"
            >
              <input
                type="radio"
                name="folderId"
                value={folder.id}
                defaultChecked={index === 0}
                className="accent-primary"
              />
              <span className="truncate">{folder.name}</span>
            </label>
          ))}
        </fieldset>
      )}
      <ActionError state={state} />
      <DialogFooter>
        <CancelButton />
        <Button type="submit" disabled={pending || others.length === 0}>
          {pending ? "Moving…" : "Move"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/**
 * The "Delete set?" dialog body. `thenOpenFolder` is for the set's own
 * pages: after deleting, go to its folder instead of staying put.
 */
export function DeleteSetConfirmation({
  set,
  thenOpenFolder = false,
}: {
  set: Pick<SetActionsSet, "id" | "title" | "pairCount">;
  thenOpenFolder?: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    () => deleteSetAction(set.id, { thenOpenFolder }),
    undefined,
  );
  const terms =
    set.pairCount === 1 ? "its 1 term" : `its ${set.pairCount} terms`;

  return (
    <form action={formAction} className="grid grid-cols-1 gap-4">
      <DialogHeader>
        <DialogTitle>Delete “{set.title}”?</DialogTitle>
        <DialogDescription>
          {set.pairCount === 0
            ? "The set is empty. This can't be undone."
            : `This also deletes ${terms}. This can't be undone.`}
        </DialogDescription>
      </DialogHeader>
      <ActionError state={state} />
      <DialogFooter>
        <CancelButton />
        <Button type="submit" variant="destructive" disabled={pending}>
          {pending ? "Deleting…" : "Delete set"}
        </Button>
      </DialogFooter>
    </form>
  );
}
