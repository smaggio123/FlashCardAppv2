"use client";

import { useActionState } from "react";
import { FormField } from "@/components/auth/form-field";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogFooter } from "@/components/ui/dialog";
import type { ActionResult, NameFormState } from "@/lib/library/form-state";

/**
 * A one-field dialog form for naming things (folder name, set title). Render
 * it inside the dialog's content: closing the dialog unmounts it, which
 * clears any error and typed text.
 */
export function NameForm({
  action,
  id,
  label,
  maxLength,
  initialName = "",
  submitLabel,
  pendingLabel,
  onSuccess,
}: {
  action: (
    previous: NameFormState,
    formData: FormData,
  ) => Promise<NameFormState>;
  /** The record being renamed, sent as the `id` field. */
  id?: string;
  label: string;
  maxLength: number;
  initialName?: string;
  submitLabel: string;
  pendingLabel: string;
  onSuccess: (id: string) => void;
}) {
  const [state, formAction, pending] = useActionState(
    async (previous: NameFormState, formData: FormData) => {
      const result = await action(previous, formData);
      if (result?.ok) onSuccess(result.id);
      return result;
    },
    undefined,
  );

  return (
    <form action={formAction} noValidate className="grid grid-cols-1 gap-4">
      {id ? <input type="hidden" name="id" value={id} /> : null}
      <FormField
        name="name"
        label={label}
        autoComplete="off"
        autoFocus
        required
        maxLength={maxLength}
        defaultValue={state?.ok === false ? state.name : initialName}
        error={state?.ok === false ? state.error : undefined}
      />
      <DialogFooter>
        <CancelButton />
        <Button type="submit" disabled={pending}>
          {pending ? pendingLabel : submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function CancelButton() {
  return (
    <DialogClose render={<Button type="button" variant="outline" />}>
      Cancel
    </DialogClose>
  );
}

/** An error from a dialog's action, announced to screen readers. */
export function ActionError({ state }: { state: ActionResult }) {
  return state?.error ? (
    <p role="alert" className="text-sm text-destructive">
      {state.error}
    </p>
  ) : null;
}
