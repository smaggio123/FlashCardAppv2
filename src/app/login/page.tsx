import type { Metadata } from "next";
import { Suspense } from "react";
import { ThemeSwitch } from "@/components/theme";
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
    <main className="relative flex flex-1 items-center justify-center p-6 pt-14">
      <ThemeSwitch className="absolute top-3 right-3" />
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
