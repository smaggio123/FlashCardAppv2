"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { loginAction } from "@/lib/auth/actions";
import { FormField } from "./form-field";

export function LoginForm() {
  const [state, formAction, pending] = useActionState(loginAction, undefined);
  const errors = state?.errors ?? {};

  // Read ?callbackUrl= when the form is submitted rather than at render, so
  // the form can be part of the prerendered page and never has to be swapped
  // out for a version that knows the URL (which could lose typed input).
  // The server only accepts same-site paths (safeCallbackUrl).
  function submit(formData: FormData) {
    const callbackUrl = new URLSearchParams(window.location.search).get(
      "callbackUrl",
    );
    if (callbackUrl) formData.set("callbackUrl", callbackUrl);
    formAction(formData);
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>
          <h1>Log in</h1>
        </CardTitle>
        <CardDescription>Welcome back to Flashcards.</CardDescription>
      </CardHeader>
      <form action={submit} noValidate>
        <CardContent className="grid grid-cols-1 gap-4">
          {errors.form ? (
            <p role="alert" className="text-sm text-destructive">
              {errors.form}
            </p>
          ) : null}
          <FormField
            name="email"
            label="Email"
            type="email"
            autoComplete="email"
            required
            defaultValue={state?.values.email}
            error={errors.email}
          />
          <FormField
            name="password"
            label="Password"
            type="password"
            autoComplete="current-password"
            required
            error={errors.password}
          />
        </CardContent>
        <CardFooter className="mt-6 flex flex-col gap-3">
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Logging in…" : "Log in"}
          </Button>
          <p className="text-sm text-muted-foreground">
            No account yet?{" "}
            <Link href="/signup" className="text-foreground underline">
              Sign up
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
