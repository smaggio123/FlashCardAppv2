"use client";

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
import type { AnswerSide } from "@/lib/study/written";

/** Asks before swapping term and definition throws a round's progress away. */
export function StartOverDialog({
  open,
  onOpenChange,
  switchingTo,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  switchingTo: AnswerSide;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Start over?</DialogTitle>
          <DialogDescription>
            Switching to {switchingTo} will reset your progress. You&apos;ll
            start over with every card.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>
            Cancel
          </DialogClose>
          <Button
            onClick={() => {
              onConfirm();
              onOpenChange(false);
            }}
          >
            Start over
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
