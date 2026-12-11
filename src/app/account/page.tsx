import { ThemeSwitch } from "@/components/theme";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  DeleteAccount,
  NameSettings,
  PasswordSettings,
} from "@/components/auth/account-forms";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Account · Flashcards" };

export default function AccountPage() {
  return (
    <main className="mx-auto w-full max-w-md flex-1 p-6">
      <div className="mb-4 flex items-center justify-between gap-2">
        <Link
          href="/library"
          className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden className="size-4" />
          Your library
        </Link>
        <ThemeSwitch className="-my-1.5 ml-auto shrink-0" />
      </div>
      <h1 className="mb-6 text-2xl font-semibold">Account</h1>
      <Suspense
        fallback={<div className="h-64 animate-pulse rounded-lg bg-muted" />}
      >
        <Account />
      </Suspense>
    </main>
  );
}

async function Account() {
  const user = await requireUser("/account");
  const section = "grid grid-cols-1 gap-3 rounded-xl border bg-card p-4";
  return (
    <div className="grid grid-cols-1 gap-4">
      <p className="text-sm wrap-anywhere text-muted-foreground">
        Signed in as {user.email}
      </p>
      <section aria-label="Your name" className={section}>
        <NameSettings name={user.name ?? ""} />
      </section>
      <section aria-label="Password" className={section}>
        <h2 className="font-semibold">Password</h2>
        <PasswordSettings email={user.email} />
      </section>
      <section aria-label="Delete account" className={section}>
        <h2 className="font-semibold">Delete account</h2>
        <p className="text-sm text-muted-foreground">
          Removes your account and everything in it, for good.
        </p>
        <DeleteAccount />
      </section>
    </div>
  );
}
