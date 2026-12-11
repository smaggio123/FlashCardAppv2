"use client";

import { useOptimistic, useState, useTransition } from "react";
import { setAnswerCheckAction } from "@/lib/library/set-actions";
import { ANSWER_CHECKS, type AnswerCheckField } from "./answer-check-labels";

type Term = {
  id: string;
  term: string;
  definition: string;
  matchCase: boolean;
  matchAccents: boolean;
};

/** A change to one term, or to every term when `pairId` is left out. */
type Change = { field: AnswerCheckField; on: boolean; pairId?: string };

/**
 * The set page's term list. Each term's case and accent checks can be ticked
 * here (or all at once above the list); a tick saves straight away.
 */
export function SetTerms({
  setId,
  terms,
  editable,
}: {
  setId: string;
  terms: Term[];
  /** The checks can be changed (only by the set's owner). */
  editable: boolean;
}) {
  // Ticks show at once and fall back to the saved ones if saving fails.
  const [shown, apply] = useOptimistic(terms, (current, change: Change) =>
    current.map((term) =>
      change.pairId === undefined || change.pairId === term.id
        ? { ...term, [change.field]: change.on }
        : term,
    ),
  );
  const [error, setError] = useState<string>();
  const [, startTransition] = useTransition();

  function save(change: Change) {
    startTransition(async () => {
      apply(change);
      setError(undefined);
      const result = await setAnswerCheckAction(
        setId,
        change.field,
        change.on,
        change.pairId,
      );
      setError(result?.error);
    });
  }

  return (
    <>
      {editable ? (
        <fieldset className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <legend className="sr-only">Typed answers, all terms</legend>
          {ANSWER_CHECKS.map((check) => {
            const on = shown.filter((term) => term[check.field]).length;
            return (
              <label key={check.field} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 accent-foreground"
                  checked={on === shown.length}
                  // A dash when only some terms have it.
                  ref={(box) => {
                    if (box) box.indeterminate = on > 0 && on < shown.length;
                  }}
                  onChange={(event) =>
                    save({ field: check.field, on: event.target.checked })
                  }
                />
                {check.all}
              </label>
            );
          })}
        </fieldset>
      ) : null}
      {error ? (
        <p role="alert" className="mb-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <ol aria-label="Terms" className="grid grid-cols-1 gap-2">
        {shown.map((term, index) => (
          <li key={term.id} className="rounded-lg border bg-card px-4 py-3">
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-6">
              <span className="font-medium wrap-anywhere">{term.term}</span>
              <span className="wrap-anywhere whitespace-pre-line text-muted-foreground">
                {term.definition}
              </span>
            </div>
            {editable ? (
              <fieldset className="mt-2 flex flex-wrap justify-end gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <legend className="sr-only">
                  Typed answers for term {index + 1}
                </legend>
                {ANSWER_CHECKS.map((check) => (
                  <label
                    key={check.field}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="checkbox"
                      className="size-4 accent-foreground"
                      checked={term[check.field]}
                      onChange={(event) =>
                        save({
                          field: check.field,
                          on: event.target.checked,
                          pairId: term.id,
                        })
                      }
                    />
                    {check.row}
                  </label>
                ))}
              </fieldset>
            ) : null}
          </li>
        ))}
      </ol>
    </>
  );
}
