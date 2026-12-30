import { canonicalBibleBook, withBibleGroup } from "./bible-books";
import { NUGGET_CARD_FIELDS, cleanList, searchWords, wantedBooks, type NuggetCardRow, type NuggetListFilters, type NuggetListPage, type NuggetListSort } from "./nugget-list.types";

/*
 * An in-memory stand-in for nugget-list.query, for unit tests that have no
 * database. It follows the same rules as the real queries;
 * nugget-list.query.db.spec.ts runs both against the same rows and fails if
 * they ever disagree.
 */

type AnyRow = Record<string, any>;

const same = (left: unknown, right: string) => String(left ?? "").toLowerCase() === right.trim().toLowerCase();

function matches(row: AnyRow, filters: NuggetListFilters) {
  if (row.status !== "published") return false;

  const text = [
    row.title, row.topic, row.tag, row.scriptureRef, row.scriptureText, row.keyPrinciple, row.marketplaceApplication, row.book, row.bibleSection,
    ...(row.practicalActionPlan ?? []), ...(row.challenges ?? []),
  ]
    .filter((field) => field !== null && field !== undefined)
    .join(" ")
    .toLowerCase();
  for (const word of searchWords(filters.search)) {
    if (!text.includes(word)) return false;
  }

  const topics = cleanList([filters.topic ?? "", ...(filters.topics ?? [])]);
  if (topics.length && !topics.some((topic) => same(row.topic, topic))) return false;
  const books = cleanList([filters.book ?? "", ...(filters.books ?? [])]);
  if (books.length) {
    const derived = withBibleGroup({ book: String(row.book ?? ""), scriptureRef: String(row.scriptureRef ?? ""), bibleSection: "" }).book;
    if (!wantedBooks(books, canonicalBibleBook).includes(derived.trim().toLowerCase())) return false;
  }
  if (filters.bibleSection?.trim() && !same(row.bibleSection, filters.bibleSection)) return false;
  if (typeof filters.gold === "boolean" && Boolean(row.isGold) !== filters.gold) return false;
  if (typeof filters.featured === "boolean" && Boolean(row.featured) !== filters.featured) return false;
  if (filters.slugs && !cleanList(filters.slugs, 200).includes(row.slug)) return false;
  if (filters.ids && !cleanList(filters.ids, 200).includes(row.id)) return false;
  if (filters.challenge?.trim() && !(row.challenges ?? []).includes(filters.challenge.trim())) return false;
  if (filters.hasAudio === true && !row.nuggetAudioUrl) return false;
  if (filters.hasMusic === true && !row.audioUrl) return false;

  return true;
}

function order(rows: AnyRow[], sort: NuggetListSort) {
  const byNumber = (first: AnyRow, second: AnyRow) => first.number - second.number;
  // Plain code-point order, which is how the test database compares text.
  const byTitle = (first: AnyRow, second: AnyRow) => (first.title < second.title ? -1 : first.title > second.title ? 1 : 0);

  return [...rows].sort((first, second) => {
    if (sort === "newest") return byNumber(second, first);
    if (sort === "published-newest" || sort === "published-oldest") {
      const firstAt = first.publishedAt ? new Date(first.publishedAt).getTime() : null;
      const secondAt = second.publishedAt ? new Date(second.publishedAt).getTime() : null;
      // Undated Nuggets go last either way.
      if (firstAt === null || secondAt === null) return (firstAt === null ? 1 : 0) - (secondAt === null ? 1 : 0) || byNumber(first, second);
      return (sort === "published-newest" ? secondAt - firstAt : firstAt - secondAt) || byNumber(first, second);
    }
    if (sort === "title-asc") return byTitle(first, second) || byNumber(first, second);
    if (sort === "title-desc") return byTitle(second, first) || byNumber(first, second);
    return byNumber(first, second);
  });
}

function card(row: AnyRow): NuggetCardRow {
  return Object.fromEntries(NUGGET_CARD_FIELDS.map((field) => [field, row[field]])) as NuggetCardRow;
}

export function fakeNuggetListQuery(rows: () => AnyRow[]) {
  return {
    NUGGET_CARD_FIELDS,

    async findPublishedNuggetPage(options: {
      filters: NuggetListFilters;
      sort: NuggetListSort;
      offset: number;
      limit: number;
      firstIds?: readonly string[];
    }): Promise<NuggetListPage> {
      const first = new Set(options.firstIds ?? []);
      const all = order(rows().filter((row) => matches(row, options.filters)), options.sort);
      const arranged = [...all.filter((row) => first.has(row.id)), ...all.filter((row) => !first.has(row.id))];

      return {
        rows: arranged.slice(options.offset, options.offset + options.limit).map(card),
        total: all.length,
      };
    },
  };
}
