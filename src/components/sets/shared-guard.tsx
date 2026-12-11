"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { isStillSharedAction } from "@/lib/library/set-actions";

/** How often to ask whether someone else's set is still shared. */
const CHECK_MS = 30_000;

/**
 * Around a shared set's page: asks the server now and then, and when the tab
 * is shown again, and takes the set away if its link has stopped working.
 */
export function SharedGuard({
  token,
  children,
}: {
  token: string;
  children: React.ReactNode;
}) {
  const [gone, setGone] = useState(false);

  useEffect(() => {
    async function check() {
      if (document.visibilityState !== "visible") return;
      try {
        if (!(await isStillSharedAction(token))) setGone(true);
      } catch {
        // Offline, say: ask again next time.
      }
    }
    const interval = setInterval(check, CHECK_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", check);
    };
  }, [token]);

  if (!gone) return children;
  return (
    <div
      role="alert"
      className="grid grid-cols-1 justify-items-center gap-3 rounded-xl border bg-card p-8 text-center"
    >
      <h1 className="text-xl font-semibold">This set is no longer shared</h1>
      <p className="text-sm text-muted-foreground">
        Its owner has made it private or deleted it.
      </p>
      <Link href="/library" className={buttonVariants({ variant: "outline" })}>
        Go to your library
      </Link>
    </div>
  );
}
