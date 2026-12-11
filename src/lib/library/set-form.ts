import { z } from "zod";
import { setTitleSchema } from "./schemas";

export const TERM_MAX_LENGTH = 500;
export const DEFINITION_MAX_LENGTH = 2000;
export const MAX_PAIRS = 250;

export type SetFormInput = {
  title: string;
  folderId: string;
  /** Per row: the saved pair's id, or "" for a new row. */
  ids?: string[];
  terms: string[];
  definitions: string[];
  /** Per row: whether its case / accent box is ticked. */
  matchCase?: boolean[];
  matchAccents?: boolean[];
};

export type RowErrors = { term?: string; definition?: string };

export type SetFormErrors = {
  title?: string;
  folderId?: string;
  /** About the rows as a whole, such as "add at least one term". */
  pairs?: string;
  /** About the save as a whole, such as the set having been deleted. */
  form?: string;
  /** Keyed by the row's position in the form, counting blank rows. */
  rows?: Record<number, RowErrors>;
};

export type SetFormData = {
  title: string;
  folderId: string;
  pairs: {
    id?: string;
    term: string;
    definition: string;
    matchCase: boolean;
    matchAccents: boolean;
  }[];
};

const termSchema = z
  .string()
  .max(
    TERM_MAX_LENGTH,
    `Keep terms to ${TERM_MAX_LENGTH} characters or fewer.`,
  );
const definitionSchema = z
  .string()
  .max(
    DEFINITION_MAX_LENGTH,
    `Keep definitions to ${DEFINITION_MAX_LENGTH} characters or fewer.`,
  );

/**
 * Validates the set editor's fields. Rows left completely blank are dropped
 * (the editor starts with empty rows); a row with only one side filled in is
 * an error on that row. Text is trimmed.
 */
export function parseSetForm(
  input: SetFormInput,
): { ok: true; data: SetFormData } | { ok: false; errors: SetFormErrors } {
  const errors: SetFormErrors = {};

  const title = setTitleSchema.safeParse(input.title);
  if (!title.success) errors.title = title.error.issues[0].message;
  if (!input.folderId) errors.folderId = "Choose a folder.";

  const rows: Record<number, RowErrors> = {};
  const pairs: SetFormData["pairs"] = [];
  const count = Math.max(input.terms.length, input.definitions.length);
  for (let index = 0; index < count; index++) {
    const term = (input.terms[index] ?? "").trim();
    // Forms send textarea line breaks as \r\n; store plain \n.
    const definition = (input.definitions[index] ?? "")
      .replace(/\r\n?/g, "\n")
      .trim();
    if (!term && !definition) continue;

    const row: RowErrors = {};
    if (!term) row.term = "Add a term, or clear this row.";
    if (!definition) row.definition = "Add a definition, or clear this row.";
    const termCheck = termSchema.safeParse(term);
    if (!termCheck.success) row.term = termCheck.error.issues[0].message;
    const definitionCheck = definitionSchema.safeParse(definition);
    if (!definitionCheck.success) {
      row.definition = definitionCheck.error.issues[0].message;
    }

    if (row.term || row.definition) rows[index] = row;
    else {
      const id = input.ids?.[index];
      const pair = {
        term,
        definition,
        matchCase: input.matchCase?.[index] ?? false,
        matchAccents: input.matchAccents?.[index] ?? false,
      };
      pairs.push(id ? { id, ...pair } : pair);
    }
  }
  if (Object.keys(rows).length > 0) errors.rows = rows;

  if (!errors.rows && pairs.length === 0) {
    errors.pairs = "Add at least one term and definition.";
  } else if (pairs.length > MAX_PAIRS) {
    errors.pairs = `A set can have up to ${MAX_PAIRS} terms.`;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    data: { title: title.data!, folderId: input.folderId, pairs },
  };
}
