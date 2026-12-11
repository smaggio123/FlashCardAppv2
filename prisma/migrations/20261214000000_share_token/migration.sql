-- AlterTable
ALTER TABLE "sets" ADD COLUMN "shareToken" TEXT;

-- Sets that are already public get a link.
UPDATE "sets" SET "shareToken" = replace(gen_random_uuid()::text, '-', '') WHERE "isPublic";

-- CreateIndex
CREATE UNIQUE INDEX "sets_shareToken_key" ON "sets"("shareToken");
