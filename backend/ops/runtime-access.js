/*
 * Run by ops/migrate.sh after the migrations, as the account that owns the
 * tables. RUNTIME_DB_ROLE names the account the API connects as.
 *
 *   4/5  Gives that account access (read and write rows, nothing more) to the
 *        tables the code describes that this account owns and it cannot yet
 *        use: in practice, tables a migration has just created.
 *   5/5  Checks it can use every table the code describes, whoever owns it.
 *        If not, exits 5 and the new version is not deployed.
 *
 * Nothing here reads or prints a row of data, a password or a connection string.
 */
const { Client } = require("pg");
const contract = require("../src/prisma/contract.json");

const tables = Object.keys(contract.storage?.namespaces?.public?.entries?.table ?? {});
const role = process.env.RUNTIME_DB_ROLE;
const code = (error) => (typeof error?.code === "string" ? error.code : "connection failed");

(async () => {
  const db = new Client({ connectionString: process.env.DATABASE_URL });

  try {
    await db.connect();

    const known = await db.query("select 1 from pg_roles where rolname = $1", [role]);
    if (known.rowCount === 0) {
      console.log(`FAILED: there is no database account named ${role}.`);
      process.exit(5);
    }

    console.log("== 4/5 Giving the API's database account access to new tables");
    try {
      // The statements are written by the database itself (format %I), so
      // every name in them is quoted correctly.
      const wanted = await db.query(
        `select c.relname as name,
                format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE %I.%I TO %I', n.nspname, c.relname, $1::text) as statement
           from pg_class c join pg_namespace n on n.oid = c.relnamespace
          where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relname = any($2::text[])
            and pg_get_userbyid(c.relowner) = current_user
            and not (has_table_privilege($1, c.oid, 'SELECT') and has_table_privilege($1, c.oid, 'INSERT')
                 and has_table_privilege($1, c.oid, 'UPDATE') and has_table_privilege($1, c.oid, 'DELETE'))
          order by 1`,
        [role, tables],
      );
      for (const row of wanted.rows) await db.query(row.statement);

      // A numbered id column draws its numbers from a sequence, which needs its own permission.
      const sequences = await db.query(
        `select s.relname as name,
                format('GRANT USAGE, SELECT ON SEQUENCE %I.%I TO %I', n.nspname, s.relname, $1::text) as statement
           from pg_class s join pg_namespace n on n.oid = s.relnamespace
           join pg_depend d on d.objid = s.oid and d.classid = 'pg_class'::regclass
                           and d.refclassid = 'pg_class'::regclass and d.deptype in ('a', 'i')
           join pg_class t on t.oid = d.refobjid
          where s.relkind = 'S' and n.nspname = 'public' and t.relname = any($2::text[])
            and pg_get_userbyid(s.relowner) = current_user
            -- The CASE keeps the privilege test off anything that is not a
            -- sequence: the database may evaluate conditions in any order.
            and case when s.relkind = 'S' then not has_sequence_privilege($1, s.oid, 'USAGE') else false end
          order by 1`,
        [role, tables],
      );
      for (const row of sequences.rows) await db.query(row.statement);

      const given = [...wanted.rows, ...sequences.rows].map((row) => row.name);
      console.log(given.length ? `access given to ${role} on: ${given.join(", ")}` : "nothing to give");
    } catch (error) {
      // Not fatal here: the check below says exactly what is still out of reach.
      console.log("could not give access:", code(error));
    }

    console.log("== 5/5 Can the API's database account use every table?");
    // Each privilege is tested on its own: a comma-separated list passes if ANY one is held.
    const missing = await db.query(
      `select t.name from unnest($2::text[]) as t(name)
        where to_regclass(format('public.%I', t.name)) is null
           or not has_table_privilege($1, format('public.%I', t.name), 'SELECT')
           or not has_table_privilege($1, format('public.%I', t.name), 'INSERT')
           or not has_table_privilege($1, format('public.%I', t.name), 'UPDATE')
           or not has_table_privilege($1, format('public.%I', t.name), 'DELETE')
        order by 1`,
      [role, tables],
    );
    if (missing.rowCount > 0) {
      console.log(`FAILED: ${role} cannot fully use: ${missing.rows.map((row) => row.name).join(", ")}`);
      console.log("Grant it access to those tables, then deploy again. The new version will not be deployed.");
      process.exit(5);
    }
    console.log(`yes (${tables.length} tables)`);

    // Only a table's owner can change its structure. Tables the API once
    // created for itself still belong to its account.
    const foreign = await db.query(
      `select c.relname as name, pg_get_userbyid(c.relowner) as owner
         from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relname = any($1::text[])
          and pg_get_userbyid(c.relowner) <> current_user
        order by 1`,
      [tables],
    );
    if (foreign.rowCount > 0) {
      console.log(
        `Note: ${foreign.rowCount} table(s) belong to another database account. A later migration cannot change their structure until an administrator moves them to this one: ` +
          foreign.rows.map((row) => `${row.name} (${row.owner})`).join(", "),
      );
    }
  } catch (error) {
    console.log("FAILED: could not check table access:", code(error));
    process.exit(5);
  } finally {
    await db.end().catch(() => {});
  }
})();
