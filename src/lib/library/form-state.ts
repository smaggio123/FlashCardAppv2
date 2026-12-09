/**
 * Result of a one-field name form (folder name, set title). `error` is shown
 * under the field and `name` refills it; on success the dialog closes.
 */
export type NameFormState =
  | { ok: true; id: string }
  | { ok: false; error: string; name: string }
  | undefined;

/** Result of a button-only action such as delete or move. */
export type ActionResult = { error: string } | undefined;

export function formText(formData: FormData, field: string) {
  const value = formData.get(field);
  return typeof value === "string" ? value : "";
}
