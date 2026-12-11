-- Whether a typed answer for this pair must match capitals and accents.
ALTER TABLE "pairs" ADD COLUMN "matchCase" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "matchAccents" BOOLEAN NOT NULL DEFAULT false;
