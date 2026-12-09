"use client";

import Link from "next/link";
import { useEffect } from "react";
import { PageMessage } from "@/components/page-message";
import { Button, buttonVariants } from "@/components/ui/button";

/**
 * What an error boundary shows when a page fails to load or render:
 * nothing is lost (saving reports its own errors), and trying again
 * re-requests the page.
 */
export function ErrorMessage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <PageMessage
      title="Something went wrong"
      actions={
        <>
          <Button onClick={() => retry()}>Try again</Button>
          <Link
            href="/library"
            className={buttonVariants({ variant: "outline" })}
          >
            Back to your library
          </Link>
        </>
      }
    >
      This page could not be loaded. Check your connection and try again.
    </PageMessage>
  );
}
