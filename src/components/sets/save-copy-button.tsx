"use client";

import { CopyPlus } from "lucide-react";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { copySetAction } from "@/lib/library/set-actions";

/** Saves someone else's public set into your own library. */
export function SaveCopyButton({ setId }: { setId: string }) {
  const [state, formAction, pending] = useActionState(
    () => copySetAction(setId),
    undefined,
  );
  return (
    <form action={formAction} className="grid grid-cols-1 gap-1">
      <Button type="submit" disabled={pending}>
        <CopyPlus aria-hidden /> {pending ? "Saving…" : "Save a copy"}
      </Button>
      {state?.error ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
