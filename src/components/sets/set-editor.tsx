"use client";

import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { NewFolderButton } from "@/components/library/folder-dialogs";
import {
  useActionState,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { FormField } from "@/components/auth/form-field";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { SET_TITLE_MAX_LENGTH } from "@/lib/library/schemas";
import { ANSWER_CHECKS, type AnswerCheckField } from "./answer-check-labels";
import { useLeaveWarning } from "./use-leave-warning";
import { useRowDrag } from "./use-row-drag";
import {
  createSetAction,
  updateSetAction,
  type SetEditorState,
} from "@/lib/library/set-actions";
import {
  DEFINITION_MAX_LENGTH,
  MAX_PAIRS,
  TERM_MAX_LENGTH,
  type RowErrors,
} from "@/lib/library/set-form";

type Row = {
  key: number;
  id?: string;
  term: string;
  definition: string;
  matchCase: boolean;
  matchAccents: boolean;
};
type Folder = { id: string; name: string };
type Direction = "up" | "down";

/** A saved set, for editing. */
export type EditableSet = {
  id: string;
  title: string;
  folderId: string;
  pairs: Omit<Required<Row>, "key">[];
  /** Changes whenever the saved set does (its updatedAt). */
  version: string;
};

type EditorProps = {
  folders: Folder[];
  defaultFolderId: string;
  set?: EditableSet;
  cancelHref: string;
};

const STARTING_ROWS = 3;

const fieldClass =
  "w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30";

function startingRows(set?: EditableSet): Row[] {
  const pairs: Omit<Row, "key">[] =
    set && set.pairs.length > 0
      ? set.pairs
      : Array.from({ length: STARTING_ROWS }, () => ({
          term: "",
          definition: "",
          matchCase: false,
          matchAccents: false,
        }));
  return pairs.map((pair, key) => ({ key, ...pair }));
}

/**
 * The set editor: title, folder, and term/definition rows that can be added,
 * removed and reordered (dragged, or moved with the arrows). Rows are plain repeated `term` and `definition`
 * fields, so the server reads them in on-screen order. Pass `set` to edit a
 * saved set; leave it out to create one.
 */
export function SetEditor(props: EditorProps) {
  // Next keeps visited pages mounted but hidden (React Activity), with their
  // state. After a successful save, or leaving without saving, start fresh next
  // time: remount the form when the page is hidden. Keying by the set's
  // version also reloads the form when the saved set changed elsewhere.
  const [resets, setResets] = useState(0);
  const resetOnHide = useRef(false);
  useLayoutEffect(
    () => () => {
      if (resetOnHide.current) {
        resetOnHide.current = false;
        setResets((count) => count + 1);
      }
    },
    [],
  );

  return (
    <SetEditorForm
      key={`${props.set?.version ?? "new"}:${resets}`}
      {...props}
      onReset={(reset) => {
        resetOnHide.current = reset;
      }}
    />
  );
}

function SetEditorForm({
  folders,
  defaultFolderId,
  set,
  cancelHref,
  onReset,
}: EditorProps & {
  /**
   * Whether to start over once the page is hidden: true when a save starts or
   * the changes are discarded, false if a save comes back with errors.
   */
  onReset: (reset: boolean) => void;
}) {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  // Row errors come back by position at the time of submitting. Each row
  // also sends its key, so the errors can be pinned to rows by key: removing
  // or moving a row afterwards can't shift an error onto its neighbour.
  const [state, formAction, pending] = useActionState(
    async (
      previous: (SetEditorState & { keys: number[] }) | undefined,
      formData: FormData,
    ) => {
      // A successful save redirects, so only a failed one returns here.
      onReset(true);
      const result = set
        ? await updateSetAction(set.id, previous, formData)
        : await createSetAction(previous, formData);
      onReset(false);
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
  const [{ rows, nextKey }, setEditor] = useState(() => {
    const initial = startingRows(set);
    return { rows: initial, nextKey: initial.length };
  });

  // Every field is controlled: React resets uncontrolled fields after a form
  // action runs, which would wipe the title when a save fails validation.
  const [title, setTitle] = useState(set?.title ?? "");
  // A saved set shows its own folder. A new one follows the folder the user
  // came from, unless they pick another during this visit: the kept draft must
  // not bring an old choice back the next time Create set is opened.
  const [pickedFolderId, setFolderId] = useState<string | null>(
    set?.folderId ?? null,
  );
  const folderId = pickedFolderId ?? defaultFolderId;
  const isNew = set === undefined;
  useLayoutEffect(
    () => () => {
      if (isNew) setFolderId(null);
    },
    [isNew],
  );

  const focusKey = useRef<number | null>(null);
  // After a move, keep keyboard focus on the moved row's arrow button.
  const focusMove = useRef<{ key: number; direction: Direction } | null>(null);
  useEffect(() => {
    const target = focusMove.current;
    if (!target) return;
    focusMove.current = null;
    const button = (direction: Direction) =>
      formRef.current?.querySelector<HTMLButtonElement>(
        `[data-move="${target.key}-${direction}"]`,
      );
    // At the top or bottom that arrow is disabled; use the other one.
    const preferred = button(target.direction);
    const other = button(target.direction === "up" ? "down" : "up");
    (preferred && !preferred.disabled ? preferred : other)?.focus();
  }, [rows]);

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
      rows: [
        ...editor.rows,
        {
          key: editor.nextKey,
          term: "",
          definition: "",
          // A check that is on for every row stays on for new ones.
          matchCase: editor.rows.every((row) => row.matchCase),
          matchAccents: editor.rows.every((row) => row.matchAccents),
        },
      ],
      nextKey: editor.nextKey + 1,
    }));
  }
  function setAll(field: AnswerCheckField, on: boolean) {
    setEditor((editor) => ({
      ...editor,
      rows: editor.rows.map((row) => ({ ...row, [field]: on })),
    }));
  }
  function removeRow(key: number) {
    setEditor((editor) => ({
      ...editor,
      rows: editor.rows.filter((row) => row.key !== key),
    }));
  }
  function moveRow(key: number, direction: Direction) {
    focusMove.current = { key, direction };
    setEditor((editor) => {
      const from = editor.rows.findIndex((row) => row.key === key);
      const to = direction === "up" ? from - 1 : from + 1;
      if (from === -1 || to < 0 || to >= editor.rows.length) return editor;
      const rows = [...editor.rows];
      [rows[from], rows[to]] = [rows[to], rows[from]];
      return { ...editor, rows };
    });
  }

  const listRef = useRef<HTMLOListElement>(null);
  const { dragging, startDrag } = useRowDrag(listRef, (key, to) => {
    setEditor((editor) => {
      const from = editor.rows.findIndex((row) => row.key === key);
      if (from === -1 || from === to) return editor;
      const rows = [...editor.rows];
      rows.splice(to, 0, ...rows.splice(from, 1));
      return { ...editor, rows };
    });
  });

  // Typed work that leaving would lose. Blank rows don't count, nor does the
  // folder of a set that has nothing in it yet.
  const filled = (list: Omit<Row, "key">[]) =>
    JSON.stringify(
      list
        .filter((row) => row.term || row.definition)
        .map((row) => [
          row.id,
          row.term,
          row.definition,
          row.matchCase,
          row.matchAccents,
        ]),
    );
  const dirty =
    title !== (set?.title ?? "") ||
    filled(rows) !== filled(set?.pairs ?? []) ||
    (set !== undefined && folderId !== set.folderId);
  useLeaveWarning(dirty, () => onReset(true));

  const hasErrors = errors !== undefined;

  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      className="grid grid-cols-1 gap-6"
    >
      {hasErrors ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
        >
          {errors.form ??
            errors.pairs ??
            "Fix the highlighted fields, then save again."}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_14rem]">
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
            {folders.length === 0 ? (
              <option value="">No folders yet</option>
            ) : null}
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
          <div className="justify-self-start">
            <NewFolderButton onCreated={setFolderId} />
          </div>
        </div>
      </div>

      <fieldset className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <legend className="sr-only">Typed answers, all terms</legend>
        {ANSWER_CHECKS.map((check) => {
          const on = rows.filter((row) => row[check.field]).length;
          return (
            <label key={check.field} className="flex items-center gap-2">
              <input
                type="checkbox"
                className="size-4 accent-foreground"
                checked={on === rows.length}
                // A dash when only some rows have it.
                ref={(box) => {
                  if (box) box.indeterminate = on > 0 && on < rows.length;
                }}
                onChange={(event) => setAll(check.field, event.target.checked)}
              />
              {check.all}
            </label>
          );
        })}
      </fieldset>

      <ol ref={listRef} aria-label="Terms" className="grid grid-cols-1 gap-3">
        {rows.map((row, index) => {
          const number = index + 1;
          const rowError = rowErrors(row.key);
          const termId = `${id}-term-${row.key}`;
          const definitionId = `${id}-definition-${row.key}`;
          return (
            <li
              key={row.key}
              data-row-key={row.key}
              className={cn(
                "rounded-lg border bg-card p-3",
                dragging === row.key &&
                  "relative z-10 border-ring shadow-xl ring-3 ring-ring/50",
              )}
            >
              <input type="hidden" name="rowKey" value={row.key} />
              <input type="hidden" name="pairId" value={row.id ?? ""} />
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-1">
                  {/* For pointers only: keyboards have the arrow buttons. */}
                  <span
                    aria-hidden
                    title={`Drag row ${number}`}
                    onPointerDown={(event) => startDrag(row.key, event)}
                    className={cn(
                      "-m-1 touch-none p-2 text-muted-foreground select-none",
                      dragging === row.key ? "cursor-grabbing" : "cursor-grab",
                    )}
                  >
                    <GripVertical className="size-4" />
                  </span>
                  <span className="text-sm font-medium text-muted-foreground">
                    {number}
                  </span>
                </div>
                <div className="flex items-center gap-0.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Move row ${number} up`}
                    data-move={`${row.key}-up`}
                    disabled={index === 0}
                    onClick={() => moveRow(row.key, "up")}
                  >
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Move row ${number} down`}
                    data-move={`${row.key}-down`}
                    disabled={index === rows.length - 1}
                    onClick={() => moveRow(row.key, "down")}
                  >
                    <ArrowDown aria-hidden />
                  </Button>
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
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
              <fieldset className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
                <legend className="sr-only">
                  Typed answers for row {number}
                </legend>
                {ANSWER_CHECKS.map((check) => (
                  <label key={check.field} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      name={check.field}
                      value={row.key}
                      className="size-4 accent-foreground"
                      checked={row[check.field]}
                      onChange={(event) =>
                        updateRow(row.key, {
                          [check.field]: event.target.checked,
                        })
                      }
                    />
                    {check.row}
                  </label>
                ))}
              </fieldset>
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
          href={cancelHref}
          className={buttonVariants({ variant: "outline" })}
        >
          Cancel
        </Link>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : set ? "Save changes" : "Create set"}
        </Button>
      </div>
    </form>
  );
}
