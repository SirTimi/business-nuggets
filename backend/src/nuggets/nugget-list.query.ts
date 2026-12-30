import { or } from "@prisma/orm-postgres/orm-client";
import { db } from "../prisma/db";
import { canonicalBibleBook, withBibleGroup } from "./bible-books";
import { NUGGET_CARD_FIELDS, cleanList, searchWords, wantedBooks, type NuggetCardRow, type NuggetListFilters, type NuggetListPage, type NuggetListSort } from "./nugget-list.types";

export { NUGGET_CARD_FIELDS, type NuggetCardRow, type NuggetListFilters, type NuggetListPage, type NuggetListSort };

/*
 * The published-Nugget list, read the way a list should be: the database
 * filters, searches, sorts, counts and pages, and only the columns a card
 * needs are loaded.
 *
 * Before this, every list request loaded every published Nugget with its full
 * teaching text and did all of that in JavaScript.
 */

/** Treats the visitor's text as plain text inside a LIKE pattern. */
export function likeLiteral(value: string) {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

// The builder's types change with every call in the chain; inside this module
// it is handled loosely and the functions below return plain typed rows.
/* eslint-disable @typescript-eslint/no-explicit-any */

/** Ids of published Nuggets tagged with a challenge. The array test is done in SQL. */
async function idsWithChallenge(challenge: string): Promise<string[]> {
  const rows = await db.runtime().query(
    db.raw.sql`
      SELECT "id" FROM "Nugget"
      WHERE "status" = 'published' AND ${challenge} = ANY("challenges")
    `
      .returnsRow({ id: "pg/text@1" })
      .build(),
  );
  return rows.map((row) => row.id);
}

/**
 * Ids of published Nuggets whose text contains every search word.
 *
 * The searchable text is the same set of fields the website has always
 * searched, including the two lists (action plan and challenges), which the
 * query builder cannot search. The words are matched as plain text.
 *
 * The statement has eight fixed slots; unused ones are "%%", which matches
 * everything.
 */
async function idsMatchingSearch(words: string[]): Promise<string[]> {
  const [a, b, c, d, e, f, g, h] = Array.from({ length: 8 }, (_, index) => `%${likeLiteral(words[index] ?? "")}%`);

  const rows = await db.runtime().query(
    db.raw.sql`
      SELECT "id" FROM (
        SELECT "id", concat_ws(' ',
          "title", "topic", "tag", "scriptureRef", "scriptureText", "keyPrinciple",
          "marketplaceApplication", "book", "bibleSection",
          array_to_string("practicalActionPlan", ' '), array_to_string("challenges", ' ')
        ) AS "text"
        FROM "Nugget" WHERE "status" = 'published'
      ) AS "searchable"
      WHERE "text" ILIKE ${a} AND "text" ILIKE ${b} AND "text" ILIKE ${c} AND "text" ILIKE ${d}
        AND "text" ILIKE ${e} AND "text" ILIKE ${f} AND "text" ILIKE ${g} AND "text" ILIKE ${h}
    `
      .returnsRow({ id: "pg/text@1" })
      .build(),
  );
  return rows.map((row) => row.id);
}

/**
 * Ids of published Nuggets in any of these books. The book is worked out as
 * the website does it (from the Scripture reference, then the stored name),
 * which plain SQL on the stored column would not match.
 */
async function idsInBooks(books: string[]): Promise<string[]> {
  const wanted = wantedBooks(books, canonicalBibleBook);
  const rows = await db.runtime().query(
    db.raw.sql`SELECT "id", "book", "scriptureRef" FROM "Nugget" WHERE "status" = 'published'`
      .returnsRow({ id: "pg/text@1", book: "pg/text@1", scriptureRef: "pg/text@1" })
      .build(),
  );
  return rows
    .filter((row) => wanted.includes(withBibleGroup({ ...row, bibleSection: "" }).book.trim().toLowerCase()))
    .map((row) => row.id);
}

async function filtered(filters: NuggetListFilters): Promise<any> {
  let query: any = db.orm.public.Nugget.where({ status: "published" });

  // Every word must be found somewhere in the Nugget's searchable text.
  const words = searchWords(filters.search);
  if (words.length) {
    const ids = await idsMatchingSearch(words);
    query = query.where((nugget: any) => nugget.id.in(ids));
  }

  // Exact match, ignoring case, as the list has always done.
  const topics = cleanList([filters.topic ?? "", ...(filters.topics ?? [])]);
  if (topics.length === 1) query = query.where((nugget: any) => nugget.topic.ilike(likeLiteral(topics[0])));
  if (topics.length > 1) query = query.where((nugget: any) => or(...topics.map((topic) => nugget.topic.ilike(likeLiteral(topic)))));

  const books = cleanList([filters.book ?? "", ...(filters.books ?? [])]);
  if (books.length) {
    const ids = await idsInBooks(books);
    query = query.where((nugget: any) => nugget.id.in(ids));
  }

  const bibleSection = filters.bibleSection?.trim();
  if (bibleSection) query = query.where((nugget: any) => nugget.bibleSection.ilike(likeLiteral(bibleSection)));

  if (typeof filters.gold === "boolean") query = query.where({ isGold: filters.gold });
  if (typeof filters.featured === "boolean") query = query.where({ featured: filters.featured });

  if (filters.slugs) query = query.where((nugget: any) => nugget.slug.in(cleanList(filters.slugs, 200)));
  if (filters.ids) query = query.where((nugget: any) => nugget.id.in(cleanList(filters.ids, 200)));

  const challenge = filters.challenge?.trim();
  if (challenge) {
    const ids = await idsWithChallenge(challenge);
    query = query.where((nugget: any) => nugget.id.in(ids));
  }

  if (filters.hasAudio === true) {
    query = query.where((nugget: any) => nugget.nuggetAudioUrl.isNotNull()).where((nugget: any) => nugget.nuggetAudioUrl.neq(""));
  }

  if (filters.hasMusic === true) {
    query = query.where((nugget: any) => nugget.audioUrl.isNotNull()).where((nugget: any) => nugget.audioUrl.neq(""));
  }

  return query;
}

function ordered(query: any, sort: NuggetListSort): any {
  switch (sort) {
    case "newest":
      return query.orderBy((nugget: any) => nugget.number.desc());
    // By publish date; Nuggets without one go last, and the number settles ties.
    case "published-newest":
      return query.orderBy([(nugget: any) => nugget.publishedAt.desc({ nulls: "last" }), (nugget: any) => nugget.number.asc()]);
    case "published-oldest":
      return query.orderBy([(nugget: any) => nugget.publishedAt.asc({ nulls: "last" }), (nugget: any) => nugget.number.asc()]);
    case "title-asc":
      return query.orderBy([(nugget: any) => nugget.title.asc(), (nugget: any) => nugget.number.asc()]);
    case "title-desc":
      return query.orderBy([(nugget: any) => nugget.title.desc(), (nugget: any) => nugget.number.asc()]);
    default:
      return query.orderBy((nugget: any) => nugget.number.asc());
  }
}

async function cards(query: any): Promise<NuggetCardRow[]> {
  return (await query.select(...NUGGET_CARD_FIELDS).all()) as NuggetCardRow[];
}

/**
 * One page of the list.
 *
 * `firstIds` puts those Nuggets (the ones that also match the filters) ahead
 * of the rest, in the chosen order. The visitor homepage uses it so the
 * Nuggets a guest can open lead the page. Paging stays consistent: page two
 * continues exactly where page one stopped.
 */
export async function findPublishedNuggetPage(options: {
  filters: NuggetListFilters;
  sort: NuggetListSort;
  offset: number;
  limit: number;
  firstIds?: readonly string[];
}): Promise<NuggetListPage> {
  const { filters, sort, offset, limit } = options;
  const firstIds = [...new Set(options.firstIds ?? [])];

  const counted = await (await filtered(filters)).aggregate((aggregate: any) => ({ total: aggregate.count() }));
  const total = Number(counted?.total ?? 0);

  if (firstIds.length === 0) {
    return { rows: await cards(ordered(await filtered(filters), sort).offset(offset).limit(limit)), total };
  }

  const leading = await cards(ordered((await filtered(filters)).where((nugget: any) => nugget.id.in(firstIds)), sort));
  const fromLeading = leading.slice(offset, offset + limit);
  const remaining = limit - fromLeading.length;

  if (remaining <= 0) return { rows: fromLeading, total };

  const rest = await cards(
    ordered((await filtered(filters)).where((nugget: any) => nugget.id.notIn(firstIds)), sort)
      .offset(Math.max(0, offset - leading.length))
      .limit(remaining),
  );

  return { rows: [...fromLeading, ...rest], total };
}
