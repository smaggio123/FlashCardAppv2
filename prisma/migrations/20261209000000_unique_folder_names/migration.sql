-- Folder names are unique per user, ignoring case (plan 9.2).

-- First rename existing duplicates: the oldest keeps its name, later ones
-- become "Name (2)", "Name (3)", ... within the 50-character limit.
DO $$
DECLARE
  folder RECORD;
  n INTEGER;
  suffix TEXT;
  candidate TEXT;
BEGIN
  FOR folder IN
    SELECT id, "userId", name
    FROM (
      SELECT id, "userId", name, "createdAt",
             row_number() OVER (
               PARTITION BY "userId", lower(name) ORDER BY "createdAt", id
             ) AS copy
      FROM folders
    ) AS numbered
    WHERE copy > 1
    ORDER BY "userId", "createdAt", id
  LOOP
    n := 2;
    LOOP
      suffix := ' (' || n || ')';
      candidate := rtrim(left(folder.name, 50 - length(suffix))) || suffix;
      EXIT WHEN NOT EXISTS (
        SELECT 1 FROM folders
        WHERE "userId" = folder."userId" AND lower(name) = lower(candidate)
      );
      n := n + 1;
    END LOOP;
    UPDATE folders SET name = candidate WHERE id = folder.id;
  END LOOP;
END $$;

-- An index on an expression, which schema.prisma can't describe.
CREATE UNIQUE INDEX "folders_userId_lower_name_key" ON folders ("userId", lower(name));
