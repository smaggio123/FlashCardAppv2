import { z } from "zod";

// The database has no length limit on names (plan step 1.1); the cap lives
// here so it can change without a migration.
export const FOLDER_NAME_MAX_LENGTH = 50;

/** The folder a new account starts with. */
export const DEFAULT_FOLDER_NAME = "My sets";

export const folderNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a folder name.")
  .max(
    FOLDER_NAME_MAX_LENGTH,
    `Keep folder names to ${FOLDER_NAME_MAX_LENGTH} characters or fewer.`,
  );

export const SET_TITLE_MAX_LENGTH = 100;

export const setTitleSchema = z
  .string()
  .trim()
  .min(1, "Enter a title.")
  .max(
    SET_TITLE_MAX_LENGTH,
    `Keep titles to ${SET_TITLE_MAX_LENGTH} characters or fewer.`,
  );
