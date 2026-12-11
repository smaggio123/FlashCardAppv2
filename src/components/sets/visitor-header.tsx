import Link from "next/link";
import { ThemeSwitch } from "@/components/theme";
import { buttonVariants } from "@/components/ui/button";

/** The top of a shared set's pages for someone who isn't signed in. */
export function VisitorHeader({
  themeSwitch = false,
  returnTo,
}: {
  /** The page to come back to after logging in or signing up. */
  returnTo: string;
  /** For pages without another place for it. */
  themeSwitch?: boolean;
}) {
  const query = new URLSearchParams({ callbackUrl: returnTo });
  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b pb-3">
      <span className="font-semibold">Flashcards</span>
      <span className="flex items-center gap-2">
        {themeSwitch ? <ThemeSwitch /> : null}
        <Link
          href={`/login?${query}`}
          className={buttonVariants({ variant: "outline" })}
        >
          Log in
        </Link>
        <Link href={`/signup?${query}`} className={buttonVariants()}>
          Sign up
        </Link>
      </span>
    </header>
  );
}
