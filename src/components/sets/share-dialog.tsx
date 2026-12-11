"use client";

import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { setVisibilityAction } from "@/lib/library/set-actions";

export type SharedSet = { id: string; title: string; isPublic: boolean };

/**
 * Sharing a set. A private one is only made public when asked ("Share and
 * copy link"); a public one shows its link, to copy, or can be made private.
 */
export function ShareDialog({
  set,
  open,
  onOpenChange,
}: {
  set: SharedSet;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <ShareBody set={set} />
      </DialogContent>
    </Dialog>
  );
}

function ShareBody({ set }: { set: SharedSet }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const linkId = useId();
  // Only built in the browser: the dialog isn't rendered on the server.
  const link = `${window.location.origin}/sets/${set.id}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setNote("Link copied.");
    } catch {
      setNote("Couldn't copy it; select the link and copy it yourself.");
    }
  }

  function setPublic(isPublic: boolean) {
    // Copy first: browsers only allow it right after a click.
    if (isPublic) void copy();
    else setNote("");
    startTransition(async () => {
      const result = await setVisibilityAction(set.id, isPublic);
      setError(result?.error);
    });
  }

  return (
    <div className="grid grid-cols-1 gap-4">
      <DialogHeader>
        <DialogTitle className="wrap-anywhere">Share “{set.title}”</DialogTitle>
        <DialogDescription>
          {set.isPublic
            ? "This set is public: anyone with the link can view and study it, and save their own copy."
            : "This set is private: only you can see it. Sharing it lets anyone with the link view and study it, and save their own copy."}
        </DialogDescription>
      </DialogHeader>
      {set.isPublic ? (
        <>
          <div className="grid grid-cols-1 gap-1">
            <label htmlFor={linkId} className="text-sm font-medium">
              Link
            </label>
            <Input
              id={linkId}
              readOnly
              value={link}
              onFocus={(event) => event.target.select()}
            />
          </div>
          <div className="flex flex-wrap justify-between gap-2">
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => setPublic(false)}
            >
              Make private
            </Button>
            <Button onClick={() => void copy()}>Copy link</Button>
          </div>
        </>
      ) : (
        <Button
          className="justify-self-end"
          disabled={pending}
          onClick={() => setPublic(true)}
        >
          Share and copy link
        </Button>
      )}
      <p role="status" className="text-sm text-muted-foreground">
        {note}
      </p>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
