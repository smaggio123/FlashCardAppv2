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
  const id = `field-${name}`;
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <div className="grid gap-2">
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
