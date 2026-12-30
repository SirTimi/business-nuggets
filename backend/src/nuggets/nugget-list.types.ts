/*
 * Shapes shared by the Nugget list query and its in-memory test stand-in.
 * This file imports nothing, so tests can load it without a database driver.
 */

/** Everything a card, a filter or an access decision needs. No teaching text. */
export const NUGGET_CARD_FIELDS = [
  "id",
  "slug",
  "number",
  "title",
  "topic",
  "tag",
  "scriptureRef",
  "scriptureText",
  "image",
  "keyPrinciple",
  "marketplaceApplication",
  "duration",
  "isGold",
  "book",
  "bibleSection",
  "challenges",
  "status",
  "featured",
  "audioUrl",
  "nuggetAudioUrl",
  "publishedAt",
  "createdAt",
  "updatedAt",
] as const;

export type NuggetCardRow = {
  id: string;
  slug: string;
  number: number;
  title: string;
  topic: string;
  tag: string;
  scriptureRef: string;
  scriptureText: string;
  image: string;
  keyPrinciple: string;
  marketplaceApplication: string;
  duration: string;
  isGold: boolean;
  book: string;
  bibleSection: string;
  challenges: string[];
  status: string;
  featured: boolean;
  audioUrl: string | null;
  nuggetAudioUrl: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type NuggetListFilters = {
  /**
   * Every word must appear somewhere in the title, topic, tag, Scripture
   * reference or text, key principle, marketplace application, book or
   * Bible section.
   */
  search?: string;
  topic?: string;
  book?: string;
  bibleSection?: string;
  gold?: boolean;
  featured?: boolean;
  /** Any of these topics (exact names, case ignored). */
  topics?: string[];
  /**
   * Any of these books. A Nugget's book is read the way the website reads it:
   * from its Scripture reference first, then from its stored book name
   * (bible-books.ts), so "Psalm 23:1" counts under Psalms.
   */
  books?: string[];
  /** Tagged with this challenge (exact name). */
  challenge?: string;
  /** Only these Nuggets, by slug or by id. */
  slugs?: string[];
  ids?: string[];
  /** Only Nuggets that have a narration track / a musical track. */
  hasAudio?: boolean;
  hasMusic?: boolean;
};

/**
 * Search words: lower-cased and split on anything that is not a letter or a
 * digit, so capitals and punctuation never matter ("Scales, abomination" is
 * the two words "scales" and "abomination"). At most eight, so one request
 * cannot build a huge query.
 */
export function searchWords(search: string | undefined): string[] {
  return (search ?? "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0, 8);
}

/** A tidy list for an "any of" filter: trimmed, without blanks or repeats, capped. */
export function cleanList(values: readonly string[] | undefined, limit = 100): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values ?? []) {
    const tidy = String(value ?? "").trim();
    const key = tidy.toLowerCase();
    if (!tidy || seen.has(key)) continue;
    seen.add(key);
    out.push(tidy);
    if (out.length >= limit) break;
  }
  return out;
}

/*
 * "oldest" / "newest" follow the Nugget number. "published-oldest" /
 * "published-newest" follow the publish date, which is what the Library's
 * Newest and Oldest mean: a draft numbered long ago and published today is new.
 */
export type NuggetListSort = "oldest" | "newest" | "published-oldest" | "published-newest" | "title-asc" | "title-desc";

const SORTS: readonly NuggetListSort[] = ["oldest", "newest", "published-oldest", "published-newest", "title-asc", "title-desc"];

/** The sort asked for, or "oldest" when it is missing or not one of ours. */
export function nuggetListSort(value?: string): NuggetListSort {
  return SORTS.includes(value as NuggetListSort) ? (value as NuggetListSort) : "oldest";
}

export type NuggetListPage = {
  rows: NuggetCardRow[];
  total: number;
};

/** The book a Nugget belongs to, as the website shows it. `derive` is bible-books' withBibleGroup. */
export function wantedBooks(books: readonly string[], canonical: (value: string) => string | undefined): string[] {
  return cleanList(books).map((book) => (canonical(book) ?? book).trim().toLowerCase());
}
