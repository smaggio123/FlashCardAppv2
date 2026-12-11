"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  changeNameAction,
  changePasswordAction,
  deleteAccountAction,
  type AccountFormState,
} from "@/lib/auth/account-actions";
import { FormField } from "./form-field";

function Messages({ state }: { state: AccountFormState }) {
  return (
    <>
      {state?.errors?.form ? (
        <p role="alert" className="text-sm text-destructive">
          {state.errors.form}
        </p>
      ) : null}
      {state?.saved ? (
        <p role="status" className="text-sm font-medium">
          {state.saved}
        </p>
      ) : null}
    </>
  );
}

export function NameSettings({ name }: { name: string }) {
  const [state, action, pending] = useActionState(changeNameAction, undefined);
  // Controlled, so saving doesn't reset the box.
  const [value, setValue] = useState(name);
  return (
    <form action={action} noValidate className="grid grid-cols-1 gap-3">
      <FormField
        name="name"
        label="Name"
        autoComplete="name"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        error={state?.errors?.name}
      />
      <Messages state={state} />
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? "Saving…" : "Save name"}
      </Button>
    </form>
  );
}

export function PasswordSettings({ email }: { email: string }) {
  const [state, action, pending] = useActionState(
    changePasswordAction,
    undefined,
  );
  return (
    <form action={action} noValidate className="grid grid-cols-1 gap-3">
      {/* Lets password managers know whose password this is. */}
      <input
        type="email"
        autoComplete="username"
        value={email}
        readOnly
        hidden
      />
      <FormField
        name="currentPassword"
        label="Current password"
        type="password"
        autoComplete="current-password"
        error={state?.errors?.currentPassword}
      />
      <FormField
        name="password"
        label="New password"
        type="password"
        autoComplete="new-password"
        error={state?.errors?.password}
      />
      <FormField
        name="confirmPassword"
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        error={state?.errors?.confirmPassword}
      />
      <Messages state={state} />
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? "Changing…" : "Change password"}
      </Button>
    </form>
  );
}

export function DeleteAccount() {
  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button
            variant="outline"
            className="justify-self-start text-destructive hover:text-destructive"
          />
        }
      >
        Delete account
      </DialogTrigger>
      <DialogContent>
        <DeleteAccountForm />
      </DialogContent>
    </Dialog>
  );
}

function DeleteAccountForm() {
  const [state, action, pending] = useActionState(
    deleteAccountAction,
    undefined,
  );
  return (
    <form action={action} noValidate className="grid grid-cols-1 gap-4">
      <DialogHeader>
        <DialogTitle>Delete your account?</DialogTitle>
        <DialogDescription>
          All your folders, sets and terms are deleted, and shared links stop
          working. Copies other people saved stay theirs. This can&apos;t be
          undone.
        </DialogDescription>
      </DialogHeader>
      <FormField
        name="password"
        label="Your password"
        type="password"
        autoComplete="current-password"
        error={state?.errors?.password}
      />
      <Messages state={state} />
      <DialogFooter>
        <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
        <Button type="submit" variant="destructive" disabled={pending}>
          {pending ? "Deleting…" : "Delete my account"}
        </Button>
      </DialogFooter>
    </form>
  );
}
