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

export type SharedSet = {
  id: string;
  title: string;
  isPublic: boolean;
  shareToken: string | null;
};

/**
 * Sharing a set. Making it public takes a confirmation; once public it has a
 * link to copy. Copying never changes who can see it.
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
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const linkId = useId();
  // Only built in the browser: the dialog isn't rendered on the server.
  const link =
    set.isPublic && set.shareToken
      ? `${window.location.origin}/sets/${set.shareToken}`
      : null;

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setNote("Link copied.");
    } catch {
      setNote("Couldn't copy it; select the link and copy it yourself.");
    }
  }

  function setPublic(isPublic: boolean) {
    setNote("");
    setConfirming(false);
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
            : "This set is private: only you can see it. Making it public lets anyone with the link view and study it, and save their own copy."}
        </DialogDescription>
      </DialogHeader>
      {link ? (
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
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {set.isPublic ? (
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => setPublic(false)}
          >
            Make private
          </Button>
        ) : confirming ? (
          <div className="flex flex-wrap gap-2">
            <Button
              autoFocus
              disabled={pending}
              className="bg-red-700 text-white hover:bg-red-800"
              onClick={() => setPublic(true)}
            >
              Make public
            </Button>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => setConfirming(true)}
          >
            Make set public
          </Button>
        )}
        <Button disabled={!link} onClick={() => void copy()}>
          Copy link
        </Button>
      </div>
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
