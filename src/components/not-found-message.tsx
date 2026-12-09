import Link from "next/link";
import { PageMessage } from "@/components/page-message";
import { buttonVariants } from "@/components/ui/button";

/** What every "no such page, set or folder" shows. */
export function NotFoundMessage() {
  return (
    <PageMessage
      title="Page not found"
      actions={
        <Link href="/library" className={buttonVariants()}>
          Back to your library
        </Link>
      }
    >
      This page could not be found.
    </PageMessage>
  );
}
