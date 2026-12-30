#!/usr/bin/env bash
#
# Read-only report on a database: where it stands against the migration set,
# whether its tables match the schema the code expects, and exactly what
# `prisma db migrate` would do to it. Nothing here writes to the database.
#
# Usage (from backend/, after `npm ci`):
#   DATABASE_URL=... bash ops/schema-report.sh
#
# The connection string, its password and its host name are masked before
# anything reaches the screen, so the output is safe to share.

set -uo pipefail

if [ -z "${DATABASE_URL:-}" ]; then
  echo "DATABASE_URL is not set." >&2
  exit 2
fi

# The password and host on their own, in case a tool echoes one outside a URL
# (a failed connection names the host in its error).
DB_PASSWORD="$(node -e '
  try { process.stdout.write(decodeURIComponent(new URL(process.env.DATABASE_URL).password)); } catch {}
' 2>/dev/null)"
DB_HOST="$(node -e '
  try { process.stdout.write(new URL(process.env.DATABASE_URL).hostname); } catch {}
' 2>/dev/null)"
# A Cloud SQL socket path, when the address uses one (?host=/cloudsql/...).
DB_SOCKET="$(node -e '
  try { process.stdout.write(new URL(process.env.DATABASE_URL).searchParams.get("host") || ""); } catch {}
' 2>/dev/null)"
export DB_PASSWORD DB_HOST DB_SOCKET

mask() {
  sed -E 's#postgres(ql)?://[^[:space:]"'"'"']+#[database url hidden]#g' \
    | node -e '
        const hide = [[process.env.DB_PASSWORD, "[password hidden]"], [process.env.DB_SOCKET, "[database socket hidden]"], [process.env.DB_HOST, "[database host hidden]"]];
        let text = "";
        process.stdin.on("data", (chunk) => (text += chunk)).on("end", () => {
          for (const [value, label] of hide) {
            // Short values and "localhost" are left alone: masking them would garble ordinary words.
            if (value && value.length >= 4 && value !== "localhost") text = text.split(value).join(label);
          }
          process.stdout.write(text);
        });
      '
}

section() {
  printf '\n===== %s =====\n' "$1"
}

run() {
  # Each command's exit code is reported; a non-zero code is a finding, not a crash.
  "$@" 2>&1 | mask
  printf '(exit %s)\n' "${PIPESTATUS[0]}"
}

section "Environment"
printf 'node %s\n' "$(node -v)"
node -e '
  // A malformed connection string makes URL parsing throw an error that
  // quotes the whole string, password included, so it is caught here and
  // never printed.
  let host;
  try {
    host = new URL(process.env.DATABASE_URL).hostname;
  } catch {
    console.log("database host kind: unreadable (DATABASE_URL is not a valid URL)");
    process.exit(0);
  }
  const isAddress = /^[0-9.]+$/.test(host) || host.includes(":");
  // Only the kind of host is shown (its last two labels), never the full name.
  console.log("database host kind:", isAddress ? "an IP address" : host === "localhost" ? "localhost" : "*." + host.split(".").slice(-2).join("."));
' 2>&1

section "1. Migrations: applied and pending"
run npx prisma migration status --format human --ascii

section "2. Does the database match the schema the code expects?"
run npx prisma db verify --format human

section "3. What 'prisma db migrate' would do (preview only, nothing is applied)"
# The route is the same picture as section 1, so only its conclusion is kept.
npx prisma db migrate --show --format human 2>&1 | mask | tail -n 6

section "4. Differences between the database and the schema file"
# "missing" = the code expects it and the database lacks it (a real problem).
# "extra"   = the database has it and the schema file does not describe it
#             (tables the app creates for itself, or columns added by hand).
npx prisma db verify --strict --schema-only --json 2>/dev/null | node -e '
  const { Client } = require("pg");
  const contract = require("./src/prisma/contract.json");
  const known = new Set(Object.keys(contract.storage?.namespaces?.public?.entries?.table ?? {}));

  let raw = "";
  process.stdin.on("data", (chunk) => (raw += chunk)).on("end", async () => {
    const lines = [];

    try {
      const issues = JSON.parse(raw.trim().split("\n").pop()).envelope?.result?.schema?.issues ?? [];
      for (const issue of issues) {
        const path = issue.path ?? [];
        const kind = issue.expected && !issue.actual ? "missing" : issue.actual && !issue.expected ? "extra  " : null;
        if (!kind) continue;
        if (path.length === 3) lines.push(`${kind} table   ${path[2]}`);
        else if (path.length === 4 && String(path[3]).startsWith("column:")) lines.push(`${kind} column  ${path[2]}.${String(path[3]).slice(7)}`);
      }
    } catch {
      lines.push("could not read the strict report");
    }

    // Tables the schema file does not mention at all. One read-only query.
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    try {
      await client.connect();
      const result = await client.query("select table_name from information_schema.tables where table_schema = $1 and table_type = $2 order by 1", ["public", "BASE TABLE"]);
      for (const row of result.rows) if (!known.has(row.table_name)) lines.push(`extra   table   ${row.table_name}`);
    } catch (error) {
      // Only the error code: a driver message can quote the host or the connection string.
      lines.push(`could not list tables: ${typeof error?.code === "string" ? error.code : "connection failed"}`);
    } finally {
      await client.end().catch(() => {});
    }

    console.log(lines.length ? [...new Set(lines)].sort().join("\n") : "none");
  });
' 2>&1 | mask

printf '\nDone. Nothing was changed.\n'
