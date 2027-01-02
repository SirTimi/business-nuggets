import { db } from "../prisma/db";
import { withBibleGroup } from "./bible-books";
import { likeLiteral } from "./nugget-list.query";

/*
 * Counts for the Library's tabs, worked out by the database.
 *
 * The Library used to download every published Nugget to count how many each
 * book has and to build the list of challenges. These three questions are now
 * asked directly, and the answers are kept for a minute.
 */

const FRESH_FOR_MS = 60_000;

type Kept<T> = { at: number; value: T };
const kept = new Map<string, Kept<unknown>>();

async function remember<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = kept.get(key) as Kept<T> | undefined;
  if (hit && Date.now() - hit.at < FRESH_FOR_MS) return hit.value;
  const value = await load();
  kept.set(key, { at: Date.now(), value });
  // Searches make many keys; keep the map small.
  if (kept.size > 200) for (const old of [...kept.keys()].slice(0, kept.size - 200)) kept.delete(old);
  return value;
}

/** For tests: forget every kept answer. */
export function forgetNuggetSummaries() {
  kept.clear();
}

/** The same rule the website uses to turn a name into an address. */
export function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export type BookCount = { book: string; count: number };
export type TopicCount = { topic: string; count: number };

/**
 * How many published Nuggets each book has, and the published total. A
 * Nugget's book is read as the website reads it (bible-books.ts): from the
 * Scripture reference first, then the stored book name.
 */
export function publishedSummary(): Promise<{ total: number; books: BookCount[]; topics: TopicCount[] }> {
  return remember("summary", async () => {
    const rows = await db.runtime().query(
      db.raw.sql`SELECT "book", "scriptureRef", "topic" FROM "Nugget" WHERE "status" = 'published'`
        .returnsRow({ book: "pg/text@1", scriptureRef: "pg/text@1", topic: "pg/text@1" })
        .build(),
    );

    const books = new Map<string, number>();
    const topics = new Map<string, number>();
    for (const row of rows) {
      const book = withBibleGroup({ book: row.book, scriptureRef: row.scriptureRef, bibleSection: "" }).book;
      books.set(book, (books.get(book) ?? 0) + 1);
      const topic = (row.topic ?? "").trim();
      if (topic) topics.set(topic, (topics.get(topic) ?? 0) + 1);
    }

    return {
      total: rows.length,
      books: [...books].map(([book, count]) => ({ book, count })).sort((a, b) => a.book.localeCompare(b.book)),
      // The topics published Nuggets actually use, as onboarding offers them.
      topics: [...topics].map(([topic, count]) => ({ topic, count })).sort((a, b) => a.topic.localeCompare(b.topic)),
    };
  });
}

export type ChallengeCard = { name: string; slug: string; count: number; firstTitle: string; topic: string };

/**
 * One page of challenges: the name, how many published Nuggets carry it, and
 * the newest of them with its topic. Most-used first, then by name.
 *
 * `topics` keeps only challenges carried by a Nugget under one of those
 * topics. They are stored names, exactly as the topic catalogue lists them:
 * the website shows a tidied name and may show several stored names as one,
 * so it sends the stored names rather than have two places tidy them.
 */
export function challengePage(options: { search?: string; topics?: string[]; offset: number; limit: number }): Promise<{ total: number; items: ChallengeCard[] }> {
  const search = (options.search ?? "").trim().slice(0, 100);
  // One text value, a name per line: names are compared whole, as the topic catalogue counts them (trimmed, case ignored).
  const topic = [...new Set((options.topics ?? []).map((name) => name.replace(/\s+/g, " ").trim().slice(0, 200).toLowerCase()).filter(Boolean))].slice(0, 50).sort().join("\n");
  const pattern = `%${likeLiteral(search)}%`;
  const limit = Math.min(Math.max(Math.trunc(options.limit) || 24, 1), 100);
  const offset = Math.max(Math.trunc(options.offset) || 0, 0);

  return remember(`challenges:${search.toLowerCase()}:${topic}:${offset}:${limit}`, async () => {
    const counted = await db.runtime().query(
      db.raw.sql`
        SELECT count(DISTINCT tagged."name")::int AS "total"
        FROM "Nugget" nugget, unnest(nugget."challenges") AS tagged("name")
        WHERE nugget."status" = 'published' AND tagged."name" ILIKE ${pattern}
          AND (${topic} = '' OR lower(btrim(regexp_replace(nugget."topic", '[[:space:]]+', ' ', 'g'))) = ANY(string_to_array(${topic}, chr(10))))
      `
        .returnsRow({ total: "pg/int4@1" })
        .build(),
    );

    const rows = await db.runtime().query(
      db.raw.sql`
        SELECT
          tagged."name" AS "name",
          count(*)::int AS "count",
          (array_agg(nugget."title" ORDER BY nugget."number" DESC))[1] AS "firstTitle",
          coalesce((array_agg(nugget."topic" ORDER BY nugget."number" DESC))[1], '') AS "topic"
        FROM "Nugget" nugget, unnest(nugget."challenges") AS tagged("name")
        WHERE nugget."status" = 'published' AND tagged."name" ILIKE ${pattern}
          AND (${topic} = '' OR lower(btrim(regexp_replace(nugget."topic", '[[:space:]]+', ' ', 'g'))) = ANY(string_to_array(${topic}, chr(10))))
        GROUP BY tagged."name"
        ORDER BY count(*) DESC, tagged."name" ASC
        LIMIT ${limit}::int OFFSET ${offset}::int
      `
        .returnsRow({ name: "pg/text@1", count: "pg/int4@1", firstTitle: "pg/text@1", topic: "pg/text@1" })
        .build(),
    );

    return {
      total: counted[0]?.total ?? 0,
      items: rows.map((row) => ({ ...row, slug: slugify(row.name) })),
    };
  });
}

/** The challenge a page address stands for, or null when no published Nugget carries one. */
export async function challengeBySlug(slug: string): Promise<{ name: string; slug: string; count: number } | null> {
  const wanted = slugify(slug);
  if (!wanted) return null;

  const all = await remember("challenge-names", async () =>
    db.runtime().query(
      db.raw.sql`
        SELECT tagged."name" AS "name", count(*)::int AS "count"
        FROM "Nugget" nugget, unnest(nugget."challenges") AS tagged("name")
        WHERE nugget."status" = 'published'
        GROUP BY tagged."name"
        ORDER BY tagged."name"
      `
        .returnsRow({ name: "pg/text@1", count: "pg/int4@1" })
        .build(),
    ),
  );

  const found = all.find((row) => slugify(row.name) === wanted);
  return found ? { name: found.name, slug: wanted, count: found.count } : null;
}
