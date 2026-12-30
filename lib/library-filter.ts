import { BIBLE_GROUPS } from "@/lib/bible-books";
import type { NuggetListFilter } from "@/lib/nuggets-api";

/*
 * Turns the Library's filters (as they sit in the address bar) into one API
 * request. The Library used to apply them itself to a downloaded copy of the
 * whole catalogue.
 */

export type LibrarySelection = {
  query: string;
  /** Category slugs: a Nugget must be in a topic of one of these categories. */
  categories: string[];
  /** Topic names. */
  topics: string[];
  /** Bible section names (BIBLE_GROUPS). */
  sections: string[];
  challenge: string;
  book: string;
  sort: string;
};

type Catalog = {
  topics: Array<{ name: string; categoryId: number | null }>;
  categories: Array<{ id: number; slug: string }>;
};

const key = (value: string) => value.trim().toLowerCase();

/** null means the selection cannot match anything, so there is nothing to ask for. */
export function libraryListFilter(selection: LibrarySelection, catalog: Catalog): NuggetListFilter | null {
  const filter: NuggetListFilter = {
    // Newest and Oldest go by publish date, as the Library always has.
    sort: selection.sort === "oldest" ? "published-oldest" : selection.sort === "az" ? "title-asc" : "published-newest",
  };

  if (selection.query.trim()) filter.search = selection.query.trim();
  if (selection.challenge) filter.challenge = selection.challenge;

  // Topics: those picked, narrowed to the picked categories when both are set.
  let topics = selection.topics.map((topic) => topic.trim()).filter(Boolean);
  if (selection.categories.length) {
    const categoryIds = new Set(catalog.categories.filter((category) => selection.categories.includes(category.slug)).map((category) => category.id));
    const inCategories = catalog.topics.filter((topic) => topic.categoryId !== null && categoryIds.has(topic.categoryId)).map((topic) => topic.name.trim());
    topics = topics.length ? topics.filter((topic) => inCategories.some((name) => key(name) === key(topic))) : inCategories;
    if (topics.length === 0) return null;
  }
  if (topics.length) filter.topics = topics;

  // Books: every book of the picked sections, narrowed to the picked book when both are set.
  let books: string[] = selection.book ? [selection.book] : [];
  if (selection.sections.length) {
    const inSections = BIBLE_GROUPS.filter((group) => selection.sections.includes(group.name)).flatMap((group) => [...group.books]);
    books = books.length ? books.filter((book) => inSections.some((name) => key(name) === key(book))) : inSections;
    if (books.length === 0) return null;
  }
  if (books.length) filter.books = books;

  return filter;
}
