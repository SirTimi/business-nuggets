-- Business Nuggets: store every member email in lower case.
--
-- Why: login and password reset look emails up in lower case, but older
-- registrations were stored exactly as typed. The application now finds those
-- accounts either way, so this script is a clean-up, not an emergency fix.
-- Apply on staging first, with an authorized role, after a verified backup.

-- 1. Collision check. This MUST return no rows before step 3 is trusted.
--    Each row is one address registered more than once in different cases.
--    Decide by hand which account is the real one (the application currently
--    signs the member in to the lower-case one if it exists, otherwise the oldest).
SELECT lower(trim("email")) AS "email",
       count(*)             AS "accounts",
       array_agg("id" ORDER BY "id") AS "userIds"
FROM "User"
GROUP BY 1
HAVING count(*) > 1;

-- 2. Preview the rows that step 3 will change.
SELECT "id", "email", lower(trim("email")) AS "newEmail"
FROM "User"
WHERE "email" <> lower(trim("email"))
ORDER BY "id";

-- 3. Normalise. Safe to re-run. Rows that collide with another account are
--    left untouched instead of failing the whole update; step 1 lists them.
BEGIN;

UPDATE "User"
SET "email" = lower(trim("email"))
WHERE "email" <> lower(trim("email"))
  AND NOT EXISTS (
    SELECT 1
    FROM "User" other
    WHERE other."id" <> "User"."id"
      AND lower(trim(other."email")) = lower(trim("User"."email"))
  );

COMMIT;

-- 4. Confirm. Should return only the collisions from step 1, ideally nothing.
SELECT "id", "email"
FROM "User"
WHERE "email" <> lower(trim("email"));
