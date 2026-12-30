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
  /** Matches title, topic, tag, Scripture reference, book or Bible section. */
  search?: string;
  topic?: string;
  book?: string;
  bibleSection?: string;
  gold?: boolean;
  featured?: boolean;
};

export type NuggetListSort = "oldest" | "newest" | "title-asc" | "title-desc";

export type NuggetListPage = {
  rows: NuggetCardRow[];
  total: number;
};
