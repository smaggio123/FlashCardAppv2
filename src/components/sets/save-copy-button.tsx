"use client";

import { CopyPlus } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { copySetAction } from "@/lib/library/set-actions";
import { DEFAULT_FOLDER_NAME } from "@/lib/library/schemas";

type Folder = { id: string; name: string; isDefault: boolean };

/** Saves someone else's public set into your own library. */
export function SaveCopyButton({
  setKey,
  title,
  folders,
}: {
  setKey: string;
  title: string;
  folders: Folder[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <CopyPlus aria-hidden /> Save a copy
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <SaveCopyForm setKey={setKey} title={title} folders={folders} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function SaveCopyForm({
  setKey,
  title,
  folders,
}: {
  setKey: string;
  title: string;
  folders: Folder[];
}) {
  const [name, setName] = useState(title);
  const [folderId, setFolderId] = useState(
    () => (folders.find((f) => f.isDefault) ?? folders[0])?.id ?? "",
  );
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const id = useId();

  function save(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await copySetAction(setKey, name, folderId);
      setError(result?.error);
    });
  }

  return (
    <form onSubmit={save} className="grid grid-cols-1 gap-4">
      <DialogHeader>
        <DialogTitle>Save a copy</DialogTitle>
        <DialogDescription>
          The copy is yours and private. Later changes to the original
          don&apos;t reach it.
        </DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-1 gap-1">
        <label htmlFor={`${id}-title`} className="text-sm font-medium">
          Title
        </label>
        <Input
          id={`${id}-title`}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <div className="grid grid-cols-1 gap-1">
        <label htmlFor={`${id}-folder`} className="text-sm font-medium">
          Folder
        </label>
        <select
          id={`${id}-folder`}
          value={folderId}
          onChange={(event) => setFolderId(event.target.value)}
          className="h-9 w-full min-w-0 rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {folders.length === 0 && (
            <option value="">{DEFAULT_FOLDER_NAME}</option>
          )}
          {folders.map((folder) => (
            <option key={folder.id} value={folder.id}>
              {folder.name}
            </option>
          ))}
        </select>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>
          Cancel
        </DialogClose>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save copy"}
        </Button>
      </DialogFooter>
    </form>
  );
}
