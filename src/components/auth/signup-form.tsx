"use client";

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
import { signUpAction } from "@/lib/auth/actions";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/schemas";
import { AuthSwitchLink } from "./auth-switch-link";
import { FormField } from "./form-field";

export function SignUpForm() {
  const [state, formAction, pending] = useActionState(signUpAction, undefined);
  const errors = state?.errors ?? {};

  // As on the login form: read where to go back to when submitting.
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
          <h1>Sign up</h1>
        </CardTitle>
        <CardDescription>Create an account to save your sets.</CardDescription>
      </CardHeader>
      <form action={submit} noValidate>
        <CardContent className="grid grid-cols-1 gap-4">
          <FormField
            name="name"
            label="Name (optional)"
            autoComplete="name"
            defaultValue={state?.values.name}
            error={errors.name}
          />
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
            autoComplete="new-password"
            required
            hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}
            error={errors.password}
          />
          <FormField
            name="confirmPassword"
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            required
            error={errors.confirmPassword}
          />
        </CardContent>
        <CardFooter className="mt-6 flex flex-col gap-3">
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Creating account…" : "Create account"}
          </Button>
          <p className="text-sm text-muted-foreground">
            Already have an account?{" "}
            <AuthSwitchLink to="/login">Log in</AuthSwitchLink>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
