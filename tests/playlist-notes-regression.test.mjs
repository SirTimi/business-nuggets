import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("dark note and playlist panels retain light foregrounds", () => {
  const css = read("app/cream-pages.css");
  assert.match(css, /\[class~="bg-\[#101010\]"\]/);
  const notes = read("app/library/personal-notes/page.tsx");
  assert.match(notes, /bn-dark-surface bg-\[#101010\]/);
  assert.match(notes, /aria-label="Note content"[\s\S]*?className="[^"]*text-white/);
});
test("playlist schema changes are explicitly deployed, never run in requests", () => {
  const service = read("backend/src/playlists/playlists.service.ts");
  assert.doesNotMatch(service, /ALTER TABLE|ensureMetadata\(/);
  // The columns are part of the schema file, so a migration creates them and
  // the deploy checks them. (They used to come from a SQL file run by hand.)
  const playlist = read("backend/src/prisma/contract.prisma").match(/model Playlist \{[\s\S]*?\n\}/)?.[0] ?? "";
  assert.match(playlist, /\bdescription\s+String\s+@default\(""\)/);
  assert.match(playlist, /\bshareToken\s+String\?\s+@unique/);
});
