"use client";

import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** A labelled input with its error message, wired up for screen readers. */
export function FormField({
  name,
  label,
  error,
  hint,
  ...inputProps
}: {
  name: string;
  label: string;
  error?: string;
  hint?: string;
} & Omit<React.ComponentProps<"input">, "name">) {
  // Unique per instance, not derived from `name`: Next keeps recently visited
  // pages mounted (hidden), so the login and sign-up forms can both be in the
  // document at once, and a shared id would point labels at the wrong input.
  const id = useId();
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <div className="grid grid-cols-1 gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...inputProps}
      />
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
