/*
 * The database has one description (contract.prisma) and one way of changing
 * (the migrations). These checks keep it that way:
 *
 *  - the API never creates or alters a table while it is running;
 *  - every table a hand-written query names is one the schema file describes,
 *    so a migration creates it and the deploy checks it.
 *
 * Before this, 14 tables existed only because the API created them on first
 * use or an operator ran a SQL file by hand, and one ("TopicCover") was
 * created by nothing in the repository at all.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import contract from "./contract.json";

const SRC = join(__dirname, "..");
const described = new Set(Object.keys((contract as any).storage.namespaces.public.entries.table));

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.ts$/.test(name) && !/\.spec\.ts$|\.d\.ts$/.test(name) ? [path] : [];
  });
}

const files = sources(SRC).map((path) => ({ name: relative(SRC, path), text: readFileSync(path, "utf8") }));

describe("one description of the database", () => {
  it("finds the API's source files", () => {
    expect(files.length).toBeGreaterThan(50);
    expect(described.size).toBeGreaterThan(40);
  });

  it("the API does not create, alter or drop tables while it runs", () => {
    const offenders = files
      .filter((file) => /\b(CREATE|ALTER|DROP)\s+(TABLE|(UNIQUE\s+)?INDEX|SEQUENCE|SCHEMA|TYPE|EXTENSION)\b/i.test(file.text))
      .map((file) => file.name);
    expect(offenders).toEqual([]);
  });

  it("every table named in a hand-written query is described in the schema file", () => {
    const unknown = new Set<string>();
    for (const file of files) {
      // "X" after FROM / JOIN / INTO / UPDATE / ONLY, as raw SQL writes a table.
      for (const match of file.text.matchAll(/\b(?:FROM|JOIN|INTO|UPDATE|ONLY)\s+(?:public\.)?"([A-Z][A-Za-z0-9_]*)"/g)) {
        if (!described.has(match[1])) unknown.add(`${match[1]} (${file.name})`);
      }
    }
    expect([...unknown].sort()).toEqual([]);
  });

  it("the tables that used to be created outside the migrations are all described", () => {
    for (const table of [
      "SubscriptionAccessPolicy", "NuggetAccessSession", "NuggetAccessGrant", "AdminRolePermission", "CommentReport",
      "ScriptureVerse", "NuggetCollection", "SiteBranding", "LegalPage", "TopicCover",
      "NuggetTopUpBundle", "NuggetTopUpOrder", "NuggetTopUpCreditLot", "NuggetTopUpRedemption",
    ]) expect(described.has(table)).toBe(true);
  });
});
