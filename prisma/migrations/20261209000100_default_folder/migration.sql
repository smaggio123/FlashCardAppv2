-- The folder every new account starts with (plan 9.3). It can be renamed but
-- not deleted. Existing accounts keep their folders as they are.
ALTER TABLE "folders" ADD COLUMN "isDefault" BOOLEAN NOT NULL DEFAULT false;
