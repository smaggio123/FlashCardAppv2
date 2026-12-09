"use client";

import { FolderPlus, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { FormField } from "@/components/auth/form-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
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
  type FolderFormState,
} from "@/lib/library/folder-actions";
import { FOLDER_NAME_MAX_LENGTH } from "@/lib/library/schemas";

type FolderAction = (
  previous: FolderFormState,
  formData: FormData,
) => Promise<FolderFormState>;

/**
 * The name form used by both "New folder" and "Rename". It lives inside the
 * dialog's content, so closing the dialog unmounts it and clears any error.
 */
function FolderNameForm({
  action,
  folderId,
  initialName = "",
  submitLabel,
  pendingLabel,
  onSuccess,
}: {
  action: FolderAction;
  folderId?: string;
  initialName?: string;
  submitLabel: string;
  pendingLabel: string;
  onSuccess: (folderId: string) => void;
}) {
  const [state, formAction, pending] = useActionState(
    async (previous: FolderFormState, formData: FormData) => {
      const result = await action(previous, formData);
      if (result?.ok) onSuccess(result.folderId);
      return result;
    },
    undefined,
  );
  const error = state?.ok === false ? state.error : undefined;

  return (
    <form action={formAction} noValidate className="grid gap-4">
      {folderId ? (
        <input type="hidden" name="folderId" value={folderId} />
      ) : null}
      <FormField
        name="name"
        label="Folder name"
        autoComplete="off"
        autoFocus
        required
        maxLength={FOLDER_NAME_MAX_LENGTH}
        defaultValue={state?.ok === false ? state.name : initialName}
        error={error}
      />
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>
          Cancel
        </DialogClose>
        <Button type="submit" disabled={pending}>
          {pending ? pendingLabel : submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Sidebar button that creates a folder and opens it. */
export function NewFolderButton() {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <FolderPlus aria-hidden /> New folder
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New folder</DialogTitle>
          <DialogDescription>Group related sets together.</DialogDescription>
        </DialogHeader>
        <FolderNameForm
          action={createFolderAction}
          submitLabel="Create folder"
          pendingLabel="Creating…"
          onSuccess={(folderId) => {
            setOpen(false);
            router.push(`/library/folders/${folderId}`);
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
  folder: { id: string; name: string; setCount: number };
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
          <DropdownMenuItem
            variant="destructive"
            onClick={() => setDialog("delete")}
          >
            <Trash2 aria-hidden /> Delete
          </DropdownMenuItem>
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
          <FolderNameForm
            action={renameFolderAction}
            folderId={folder.id}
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
    <form action={formAction} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Delete “{folder.name}”?</DialogTitle>
        <DialogDescription>
          {folder.setCount === 0
            ? "The folder is empty. This can't be undone."
            : `This also deletes ${sets} and all of their terms. This can't be undone.`}
        </DialogDescription>
      </DialogHeader>
      {state?.error ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>
          Cancel
        </DialogClose>
        <Button type="submit" variant="destructive" disabled={pending}>
          {pending ? "Deleting…" : "Delete folder"}
        </Button>
      </DialogFooter>
    </form>
  );
}
