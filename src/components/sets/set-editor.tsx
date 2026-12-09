"use client";

import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useActionState, useId, useRef, useState } from "react";
import { FormField } from "@/components/auth/form-field";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { SET_TITLE_MAX_LENGTH } from "@/lib/library/schemas";
import {
  createSetAction,
  type SetEditorState,
} from "@/lib/library/set-actions";
import {
  DEFINITION_MAX_LENGTH,
  MAX_PAIRS,
  TERM_MAX_LENGTH,
  type RowErrors,
} from "@/lib/library/set-form";

type Row = { key: number; term: string; definition: string };
type Folder = { id: string; name: string };

const STARTING_ROWS = 3;

const fieldClass =
  "w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30";

/**
 * The set editor: title, folder, and term/definition rows. Rows are plain
 * repeated `term` and `definition` fields, so the server reads them in order.
 */
export function SetEditor({
  folders,
  defaultFolderId,
}: {
  folders: Folder[];
  defaultFolderId: string;
}) {
  const id = useId();
  // Row errors come back by position at the time of submitting. Each row
  // also sends its key, so the errors can be pinned to rows by key: removing
  // a row afterwards can't shift an error onto its neighbour.
  const [state, formAction, pending] = useActionState(
    async (
      previous: (SetEditorState & { keys: number[] }) | undefined,
      formData: FormData,
    ) => {
      const result = await createSetAction(previous, formData);
      const keys = formData.getAll("rowKey").map(Number);
      return result ? { ...result, keys } : undefined;
    },
    undefined,
  );
  const errors = state?.errors;
  const rowErrors = (key: number): RowErrors | undefined => {
    const index = state?.keys.indexOf(key) ?? -1;
    return index === -1 ? undefined : errors?.rows?.[index];
  };

  // Keys are counters, not random IDs, so server and client render alike.
  const [{ rows, nextKey }, setEditor] = useState(() => ({
    rows: Array.from({ length: STARTING_ROWS }, (_, key): Row => ({
      key,
      term: "",
      definition: "",
    })),
    nextKey: STARTING_ROWS,
  }));

  // Every field is controlled: React resets uncontrolled fields after a form
  // action runs, which would wipe the title when a save fails validation.
  const [title, setTitle] = useState("");
  const [folderId, setFolderId] = useState(defaultFolderId);

  const focusKey = useRef<number | null>(null);

  function updateRow(key: number, change: Partial<Row>) {
    setEditor((editor) => ({
      ...editor,
      rows: editor.rows.map((row) =>
        row.key === key ? { ...row, ...change } : row,
      ),
    }));
  }
  function addRow() {
    focusKey.current = nextKey;
    setEditor((editor) => ({
      rows: [...editor.rows, { key: editor.nextKey, term: "", definition: "" }],
      nextKey: editor.nextKey + 1,
    }));
  }
  function removeRow(key: number) {
    setEditor((editor) => ({
      ...editor,
      rows: editor.rows.filter((row) => row.key !== key),
    }));
  }

  if (folders.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
        Sets live in folders, and you don&apos;t have one yet.{" "}
        <Link href="/library" className="underline underline-offset-3">
          Create a folder in your library
        </Link>{" "}
        first.
      </p>
    );
  }

  const hasErrors = errors !== undefined;

  return (
    <form action={formAction} noValidate className="grid gap-6">
      {hasErrors ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
        >
          {errors.pairs ?? "Fix the highlighted fields, then save again."}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-[1fr_14rem]">
        <FormField
          name="title"
          label="Title"
          autoComplete="off"
          required
          maxLength={SET_TITLE_MAX_LENGTH}
          placeholder="e.g. French basics"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          error={errors?.title}
        />
        <div className="grid content-start gap-2">
          <Label htmlFor={`${id}-folder`}>Folder</Label>
          <select
            id={`${id}-folder`}
            name="folderId"
            value={folderId}
            onChange={(event) => setFolderId(event.target.value)}
            aria-invalid={errors?.folderId ? true : undefined}
            aria-describedby={
              errors?.folderId ? `${id}-folder-error` : undefined
            }
            className={cn(fieldClass, "h-8 py-1")}
          >
            {folders.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.name}
              </option>
            ))}
          </select>
          {errors?.folderId ? (
            <p id={`${id}-folder-error`} className="text-sm text-destructive">
              {errors.folderId}
            </p>
          ) : null}
        </div>
      </div>

      <ol aria-label="Terms" className="grid gap-3">
        {rows.map((row, index) => {
          const number = index + 1;
          const rowError = rowErrors(row.key);
          const termId = `${id}-term-${row.key}`;
          const definitionId = `${id}-definition-${row.key}`;
          return (
            <li key={row.key} className="rounded-lg border bg-card p-3">
              <input type="hidden" name="rowKey" value={row.key} />
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium text-muted-foreground">
                  {number}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove row ${number}`}
                  disabled={rows.length === 1}
                  onClick={() => removeRow(row.key)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid content-start gap-1">
                  <input
                    id={termId}
                    name="term"
                    value={row.term}
                    onChange={(event) =>
                      updateRow(row.key, { term: event.target.value })
                    }
                    ref={(element) => {
                      if (element && focusKey.current === row.key) {
                        element.focus();
                        focusKey.current = null;
                      }
                    }}
                    autoComplete="off"
                    maxLength={TERM_MAX_LENGTH}
                    aria-invalid={rowError?.term ? true : undefined}
                    aria-describedby={
                      rowError?.term ? `${termId}-error` : undefined
                    }
                    className={cn(fieldClass, "h-9")}
                  />
                  <label
                    htmlFor={termId}
                    className="text-xs font-medium text-muted-foreground uppercase"
                  >
                    Term<span className="sr-only"> {number}</span>
                  </label>
                  {rowError?.term ? (
                    <p
                      id={`${termId}-error`}
                      className="text-sm text-destructive"
                    >
                      {rowError.term}
                    </p>
                  ) : null}
                </div>
                <div className="grid content-start gap-1">
                  <textarea
                    id={definitionId}
                    name="definition"
                    value={row.definition}
                    onChange={(event) =>
                      updateRow(row.key, { definition: event.target.value })
                    }
                    rows={1}
                    maxLength={DEFINITION_MAX_LENGTH}
                    aria-invalid={rowError?.definition ? true : undefined}
                    aria-describedby={
                      rowError?.definition ? `${definitionId}-error` : undefined
                    }
                    className={cn(
                      fieldClass,
                      "field-sizing-content min-h-9 resize-none",
                    )}
                  />
                  <label
                    htmlFor={definitionId}
                    className="text-xs font-medium text-muted-foreground uppercase"
                  >
                    Definition<span className="sr-only"> {number}</span>
                  </label>
                  {rowError?.definition ? (
                    <p
                      id={`${definitionId}-error`}
                      className="text-sm text-destructive"
                    >
                      {rowError.definition}
                    </p>
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <Button
        type="button"
        variant="outline"
        onClick={addRow}
        disabled={rows.length >= MAX_PAIRS}
        className="justify-self-start"
      >
        <Plus aria-hidden /> Add term
      </Button>

      <div className="flex justify-end gap-2 border-t pt-4">
        <Link
          href="/library"
          className={buttonVariants({ variant: "outline" })}
        >
          Cancel
        </Link>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Create set"}
        </Button>
      </div>
    </form>
  );
}
