import type { Metadata } from "next";
import { Suspense } from "react";
import { RedirectIfSignedIn } from "@/components/auth/redirect-if-signed-in";
import { LoginForm } from "@/components/auth/login-form";
import { safeCallbackUrl } from "@/lib/auth/schemas";

export const metadata: Metadata = { title: "Log in · Flashcards" };

type SearchParams = Promise<{ callbackUrl?: string | string[] }>;

// The form is prerendered without a callback URL. Once the request arrives,
// the version below swaps in with the callbackUrl from the query string (and
// signed-in users are redirected).
export default function LoginPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <Suspense fallback={<LoginForm />}>
        <LoginWithCallback searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function LoginWithCallback({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const target = safeCallbackUrl((await searchParams).callbackUrl);
  return (
    <>
      <RedirectIfSignedIn to={target} />
      <LoginForm callbackUrl={target} />
    </>
  );
}
