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

echo "== 1/5 Is the database signed?"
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

echo "== 2/5 Applying pending migrations"
"$prisma" db migrate --yes --format human 2>&1 | mask
code="${PIPESTATUS[0]}"

if [ "$code" -ne 0 ]; then
  echo "FAILED: the migrations did not apply (exit $code). The new version will not be deployed."
  exit "$code"
fi

echo "== 3/5 Does the database match the schema the code expects?"
"$prisma" db verify --format human 2>&1 | mask
code="${PIPESTATUS[0]}"

if [ "$code" -ne 0 ]; then
  echo "FAILED: the database does not match the schema after migrating (exit $code). The new version will not be deployed."
  exit "$code"
fi

# The API connects with a different, restricted database account. A table that
# a migration just created belongs to the account running the migrations, and
# the API's account cannot touch it until it is given access. Step 4 gives that
# access (read and write rows, nothing more) on the tables this account owns;
# step 5 then checks every table, whoever owns it.
if [ -z "${RUNTIME_DB_ROLE:-}" ]; then
  echo "== 4/5 Giving the API's database account access to new tables"
  echo "skipped (RUNTIME_DB_ROLE is not set)"
  echo "== 5/5 Can the API's database account use every table?"
  echo "skipped (RUNTIME_DB_ROLE is not set)"
else
  node ops/runtime-access.js || exit 5
fi

echo "Database is up to date."
