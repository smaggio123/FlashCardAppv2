"use client";

import { FolderPlus, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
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

/** The folder page's "…" menu with Rename and Delete. */
export function FolderActions({
  folder,
}: {
  folder: { id: string; name: string; setCount: number; isDefault: boolean };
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
              size="icon"
              aria-label={`Actions for folder ${folder.name}`}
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
        <DialogContent>
          <DeleteFolderConfirmation folder={folder} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function DeleteFolderConfirmation({
  folder,
}: {
  folder: { id: string; name: string; setCount: number };
}) {
  const [state, formAction, pending] = useActionState(
    () => deleteFolderAction(folder.id),
    undefined,
  );
  const sets =
    folder.setCount === 1 ? "its 1 set" : `its ${folder.setCount} sets`;

  return (
    <form action={formAction} className="grid grid-cols-1 gap-4">
      <DialogHeader>
        <DialogTitle>Delete “{folder.name}”?</DialogTitle>
        <DialogDescription>
          {folder.setCount === 0
            ? "The folder is empty. This can't be undone."
            : `This also deletes ${sets} and all of their terms. This can't be undone.`}
        </DialogDescription>
      </DialogHeader>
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
