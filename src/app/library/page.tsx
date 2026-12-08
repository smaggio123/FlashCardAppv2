// Placeholder until the real library page (plan step 3.1). It shows who is
// signed in and has the log-out button.
import type { Metadata } from "next";
import { Suspense } from "react";
import { LogoutButton } from "@/components/auth/logout-button";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Library · Flashcards" };

export default function LibraryPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
      <h1 className="text-2xl font-semibold">Your library</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <SignedInAs />
      </Suspense>
      <LogoutButton />
    </main>
  );
}

async function SignedInAs() {
  // src/proxy.ts already redirects visitors with no session cookie. This
  // catches the rest: cookies for expired, signed-out or made-up sessions.
  const user = await requireUser("/library");
  return (
    <p className="text-muted-foreground">
      Signed in as {user.name ?? user.email}
    </p>
  );
}
