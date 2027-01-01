import type { BibleGroup } from "@/lib/bible-books";

export type BibleSection = BibleGroup
  | "The Pentateuch"
  | "History & Leadership"
  | "Wisdom Literature"
  | "The Prophets"
  | "New Testament";

export type Nugget = {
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
  details?: string | null;
  marketplaceApplication: string;
  practicalActionPlan: string[];
  duration: string;
  isGold: boolean;
  locked?: boolean;
  accessLocked?: boolean;
  accessAvailable?: boolean;
  accessReason?: string;
  accessExpiresAt?: string | null;
  accessRestored?: boolean;
  /** When the member's paid plan ends. accessExpiresAt is three days later: the moment opened Nuggets lock. */
  planEndsAt?: string | null;
  accessInGrace?: boolean;
  accessFromTopUp?: boolean;
  accessDurationHours?: number;
  accessAvailableAt?: string | null;
  /** One of the public previews every visitor may read. */
  publicPreview?: boolean;
  /** Sent without the Reader-only teaching (Premium). */
  previewOnly?: boolean;
  book: string;
  bibleSection: BibleSection;
  challenges: string[];
  audioUrl?: string | null;
  nuggetAudioUrl?: string | null;
  musicalImage?: string | null;
  musicalAudioUrl?: string | null;
  publishedAt: string;
};

export type Collection = {
  slug: string;
  title: string;
  description: string;
  nuggetSlugs: string[];
};
/** What the API tells a visitor about a Nugget they may not open. */
export type NuggetGateTeaser = {
  slug: string;
  number: number;
  title: string;
  topic: string;
  tag: string;
  scriptureRef: string;
  image: string | null;
  isGold: boolean;
  teaser: string;
};
