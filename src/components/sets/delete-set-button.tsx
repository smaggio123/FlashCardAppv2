"use client";

import { Trash2 } from "lucide-react";
import { DeleteSetConfirmation } from "@/components/library/set-actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";

/**
 * Delete button for a set's own pages. Asks for confirmation (the same
 * dialog as the library's set menu), then goes to the set's folder.
 */
export function DeleteSetButton({
  set,
}: {
  set: { id: string; title: string; pairCount: number };
}) {
  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button
            variant="outline"
            className="text-destructive hover:text-destructive"
          />
        }
      >
        <Trash2 aria-hidden /> Delete set
      </DialogTrigger>
      <DialogContent>
        <DeleteSetConfirmation set={set} thenOpenFolder />
      </DialogContent>
    </Dialog>
  );
}
