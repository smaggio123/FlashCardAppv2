import type { Metadata } from "next";
import { Suspense } from "react";
import { ThemeSwitch } from "@/components/theme";
import { RedirectIfSignedIn } from "@/components/auth/redirect-if-signed-in";
import { SignUpForm } from "@/components/auth/signup-form";

export const metadata: Metadata = { title: "Sign up · Flashcards" };

export default function SignUpPage() {
  return (
    <main className="relative flex flex-1 items-center justify-center p-6 pt-14">
      <ThemeSwitch className="absolute top-3 right-3" />
      <Suspense fallback={null}>
        <RedirectIfSignedIn to="/library" />
      </Suspense>
      <SignUpForm />
    </main>
  );
}
