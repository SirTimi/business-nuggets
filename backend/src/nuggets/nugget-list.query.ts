import { or } from "@prisma/orm-postgres/orm-client";
import { db } from "../prisma/db";
import { NUGGET_CARD_FIELDS, type NuggetCardRow, type NuggetListFilters, type NuggetListPage, type NuggetListSort } from "./nugget-list.types";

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

function filtered(filters: NuggetListFilters): any {
  let query: any = db.orm.public.Nugget.where({ status: "published" });

  const search = filters.search?.trim();
  if (search) {
    const pattern = `%${likeLiteral(search)}%`;
    query = query.where((nugget: any) =>
      or(
        nugget.title.ilike(pattern),
        nugget.topic.ilike(pattern),
        nugget.tag.ilike(pattern),
        nugget.scriptureRef.ilike(pattern),
        nugget.book.ilike(pattern),
        nugget.bibleSection.ilike(pattern),
      ),
    );
  }

  // Exact match, ignoring case, as the list has always done.
  const topic = filters.topic?.trim();
  if (topic) query = query.where((nugget: any) => nugget.topic.ilike(likeLiteral(topic)));

  const book = filters.book?.trim();
  if (book) query = query.where((nugget: any) => nugget.book.ilike(likeLiteral(book)));

  const bibleSection = filters.bibleSection?.trim();
  if (bibleSection) query = query.where((nugget: any) => nugget.bibleSection.ilike(likeLiteral(bibleSection)));

  if (typeof filters.gold === "boolean") query = query.where({ isGold: filters.gold });
  if (typeof filters.featured === "boolean") query = query.where({ featured: filters.featured });

  return query;
}

function ordered(query: any, sort: NuggetListSort): any {
  switch (sort) {
    case "newest":
      return query.orderBy((nugget: any) => nugget.number.desc());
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

  const counted = await filtered(filters).aggregate((aggregate: any) => ({ total: aggregate.count() }));
  const total = Number(counted?.total ?? 0);

  if (firstIds.length === 0) {
    return { rows: await cards(ordered(filtered(filters), sort).offset(offset).limit(limit)), total };
  }

  const leading = await cards(ordered(filtered(filters).where((nugget: any) => nugget.id.in(firstIds)), sort));
  const fromLeading = leading.slice(offset, offset + limit);
  const remaining = limit - fromLeading.length;

  if (remaining <= 0) return { rows: fromLeading, total };

  const rest = await cards(
    ordered(filtered(filters).where((nugget: any) => nugget.id.notIn(firstIds)), sort)
      .offset(Math.max(0, offset - leading.length))
      .limit(remaining),
  );

  return { rows: [...fromLeading, ...rest], total };
}
