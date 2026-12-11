"use client";

import { Share2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ShareDialog, type SharedSet } from "./share-dialog";

/** The Share button on a set's own page. */
export function ShareButton({ set }: { set: SharedSet }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Share2 aria-hidden /> Share
      </Button>
      <ShareDialog set={set} open={open} onOpenChange={setOpen} />
    </>
  );
}
