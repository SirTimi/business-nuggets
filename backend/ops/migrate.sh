#!/usr/bin/env bash
#
# Applies pending database migrations, then confirms the database matches the
# schema the code expects.
#
# The deploy pipeline runs this as a one-off Cloud Run job, using the new API
# image, BEFORE that image takes any traffic. If it fails, the deploy stops and
# the version already serving stays in place.
#
# It refuses to run against a database that has never been signed (see
# `prisma db sign`), because on such a database "pending" would mean every
# migration since the first one.

set -uo pipefail

cd "$(dirname "$0")/.."

prisma=node_modules/.bin/prisma

mask() {
  sed -E 's#postgres(ql)?://[^[:space:]"'"'"']+#[database url hidden]#g'
}

echo "== 1/4 Is the database signed?"
state="$("$prisma" db verify --json 2>/dev/null | tail -n 1)"

if grep -q '"CONTRACT.MARKER_MISSING"' <<<"$state"; then
  echo "REFUSED: this database has never been signed, so its migration state is unknown."
  echo "Sign it once by hand (prisma db sign), then deploy again. Nothing was changed."
  exit 3
fi

if [ -z "$state" ] || grep -q '"DRIVER\.' <<<"$state"; then
  echo "FAILED: could not reach the database to check it. Nothing was changed."
  exit 2
fi
echo "yes"

echo "== 2/4 Applying pending migrations"
"$prisma" db migrate --yes --format human 2>&1 | mask
code="${PIPESTATUS[0]}"

if [ "$code" -ne 0 ]; then
  echo "FAILED: the migrations did not apply (exit $code). The new version will not be deployed."
  exit "$code"
fi

echo "== 3/4 Does the database match the schema the code expects?"
"$prisma" db verify --format human 2>&1 | mask
code="${PIPESTATUS[0]}"

if [ "$code" -ne 0 ]; then
  echo "FAILED: the database does not match the schema after migrating (exit $code). The new version will not be deployed."
  exit "$code"
fi

# The API connects with a different, restricted database account. A table that
# a migration just created is useless to it until that account is granted
# access, and the API would only find out at its first query. Check now.
echo "== 4/4 Can the API's database account use every table?"
if [ -z "${RUNTIME_DB_ROLE:-}" ]; then
  echo "skipped (RUNTIME_DB_ROLE is not set)"
else
  node -e '
    const { Client } = require("pg");
    const contract = require("./src/prisma/contract.json");
    const tables = Object.keys(contract.storage?.namespaces?.public?.entries?.table ?? {});
    const role = process.env.RUNTIME_DB_ROLE;
    (async () => {
      const db = new Client({ connectionString: process.env.DATABASE_URL });
      try {
        await db.connect();
        const known = await db.query("select 1 from pg_roles where rolname = $1", [role]);
        if (known.rowCount === 0) { console.log(`FAILED: there is no database account named ${role}.`); process.exit(5); }
        // Each privilege is tested on its own: a comma-separated list passes if ANY one is held.
        const result = await db.query(
          `select t.name from unnest($2::text[]) as t(name)
            where to_regclass(format($3, t.name)) is null
               or not has_table_privilege($1, format($3, t.name), $4)
               or not has_table_privilege($1, format($3, t.name), $5)
               or not has_table_privilege($1, format($3, t.name), $6)
               or not has_table_privilege($1, format($3, t.name), $7)`,
          [role, tables, "public.%I", "SELECT", "INSERT", "UPDATE", "DELETE"],
        );
        if (result.rowCount > 0) {
          console.log(`FAILED: ${role} cannot fully use: ${result.rows.map((row) => row.name).join(", ")}`);
          console.log("Grant it access to those tables, then deploy again. The new version will not be deployed.");
          process.exit(5);
        }
        console.log(`yes (${tables.length} tables)`);
      } catch (error) {
        console.log("FAILED: could not check table access:", typeof error?.code === "string" ? error.code : "connection failed");
        process.exit(5);
      } finally {
        await db.end().catch(() => {});
      }
    })();
  ' || exit 5
fi

echo "Database is up to date."
