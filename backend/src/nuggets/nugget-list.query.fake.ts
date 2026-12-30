import { NUGGET_CARD_FIELDS, type NuggetCardRow, type NuggetListFilters, type NuggetListPage, type NuggetListSort } from "./nugget-list.types";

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

  const search = filters.search?.trim().toLowerCase();
  if (search) {
    const fields = [row.title, row.topic, row.tag, row.scriptureRef, row.book, row.bibleSection];
    if (!fields.some((field) => String(field ?? "").toLowerCase().includes(search))) return false;
  }

  if (filters.topic?.trim() && !same(row.topic, filters.topic)) return false;
  if (filters.book?.trim() && !same(row.book, filters.book)) return false;
  if (filters.bibleSection?.trim() && !same(row.bibleSection, filters.bibleSection)) return false;
  if (typeof filters.gold === "boolean" && Boolean(row.isGold) !== filters.gold) return false;
  if (typeof filters.featured === "boolean" && Boolean(row.featured) !== filters.featured) return false;

  return true;
}

function order(rows: AnyRow[], sort: NuggetListSort) {
  const byNumber = (first: AnyRow, second: AnyRow) => first.number - second.number;
  // Plain code-point order, which is how the test database compares text.
  const byTitle = (first: AnyRow, second: AnyRow) => (first.title < second.title ? -1 : first.title > second.title ? 1 : 0);

  return [...rows].sort((first, second) => {
    if (sort === "newest") return byNumber(second, first);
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
