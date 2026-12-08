import type { Metadata } from "next";
import { Suspense } from "react";
import { RedirectIfSignedIn } from "@/components/auth/redirect-if-signed-in";
import { LoginForm } from "@/components/auth/login-form";
import { safeCallbackUrl } from "@/lib/auth/schemas";

export const metadata: Metadata = { title: "Log in · Flashcards" };

type SearchParams = Promise<{ callbackUrl?: string | string[] }>;

// The form is static and prerendered; it reads ?callbackUrl= itself when
// submitted. Only the signed-in check waits for the request.
export default function LoginPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <Suspense fallback={null}>
        <SendSignedInUsersOn searchParams={searchParams} />
      </Suspense>
      <LoginForm />
    </main>
  );
}

async function SendSignedInUsersOn({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const target = safeCallbackUrl((await searchParams).callbackUrl);
  return <RedirectIfSignedIn to={target} />;
}
