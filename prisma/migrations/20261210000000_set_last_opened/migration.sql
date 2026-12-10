-- "All sets" is ordered by when each set was last opened (plan 10.3).
ALTER TABLE "sets" ADD COLUMN "lastOpenedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Existing sets keep the order they had.
UPDATE "sets" SET "lastOpenedAt" = "updatedAt";
