import Link from "next/link";
import { Suspense } from "react";
import { RedirectIfSignedIn } from "@/components/auth/redirect-if-signed-in";
import { buttonVariants } from "@/components/ui/button";

// Landing page. The content is static; only the signed-in check waits for
// the request, so signed-in users still end up in their library.
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8">
      <Suspense fallback={null}>
        <RedirectIfSignedIn to="/library" />
      </Suspense>
      <h1 className="text-3xl font-semibold">Flashcards</h1>
      <p className="text-muted-foreground">
        Make sets of terms and definitions, then study them your way.
      </p>
      <div className="flex gap-3">
        <Link href="/signup" className={buttonVariants()}>
          Sign up
        </Link>
        <Link href="/login" className={buttonVariants({ variant: "outline" })}>
          Log in
        </Link>
      </div>
    </main>
  );
}
