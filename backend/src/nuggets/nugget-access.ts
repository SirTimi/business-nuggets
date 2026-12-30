/**
 * Server-side reading rules for people without Premium access.
 *
 * - Guests may read the public previews only: the newest non-Gold published
 *   Nuggets. This is a fixed set, not a monthly allowance.
 * - Free members may read the public previews without using their allowance,
 *   plus the Free plan's monthly allowance of other non-Gold Nuggets.
 * - Nobody without Premium receives the Reader-only teaching fields.
 *
 * Gold and Premium rules are decided elsewhere and are not changed here.
 */
export const PUBLIC_PREVIEW_COUNT = 3;

export const DEFAULT_FREE_MONTHLY_NUGGETS = 5;

export const TEASER_EXCERPT_LENGTH = 220;

export type PublicPreviewCandidate = {
  id: string;
  number: number;
  isGold: boolean;
  publishedAt: string | null;
};

function publishedTime(candidate: PublicPreviewCandidate) {
  const time = Date.parse(candidate.publishedAt ?? "");
  return Number.isFinite(time) ? time : 0;
}

/** Newest non-Gold published Nuggets, newest first. Ties fall back to the Nugget number. */
export function publicPreviewIds(
  published: readonly PublicPreviewCandidate[],
  count = PUBLIC_PREVIEW_COUNT,
): Set<string> {
  return new Set(
    published
      .filter((nugget) => !nugget.isGold)
      .sort((first, second) => publishedTime(second) - publishedTime(first) || second.number - first.number)
      .slice(0, count)
      .map((nugget) => nugget.id),
  );
}

/** Short plain-text card teaser. Formatting is removed so a cut can never leave broken markup. */
export function nuggetTeaserExcerpt(
  value: string | null | undefined,
  maxLength = TEASER_EXCERPT_LENGTH,
): string {
  const text = (value ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\*\*|__/g, "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > maxLength * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/** The full teaching (Reader) stays Premium, even on a Nugget a free reader may open. */
export function withoutReaderFields<T extends object>(nugget: T) {
  return {
    ...nugget,
    details: "",
    practicalActionPlan: [] as string[],
    previewOnly: true,
  };
}

/** List/card view of a Nugget the caller may not open: no teaching text and no audio. */
export function lockedTeaser<
  T extends {
    keyPrinciple: string;
    marketplaceApplication: string;
  },
>(nugget: T, accessReason: string) {
  return {
    ...nugget,
    locked: true,
    accessLocked: true,
    accessAvailable: false,
    accessReason,
    scriptureText: "",
    keyPrinciple: nuggetTeaserExcerpt(nugget.keyPrinciple || nugget.marketplaceApplication),
    details: "",
    marketplaceApplication: "",
    practicalActionPlan: [] as string[],
    audioUrl: null,
    nuggetAudioUrl: null,
  };
}

/**
 * What a visitor may know about a Nugget they cannot open: enough to show
 * what it is on the gate. The same fields a locked Library card already has.
 */
export function gateTeaser(nugget: {
  slug: string;
  number: number;
  title: string;
  topic?: string | null;
  tag?: string | null;
  scriptureRef?: string | null;
  image?: string | null;
  isGold?: boolean | null;
  keyPrinciple?: string | null;
  marketplaceApplication?: string | null;
}) {
  return {
    slug: nugget.slug,
    number: nugget.number,
    title: nugget.title,
    topic: nugget.topic ?? "",
    tag: nugget.tag ?? "",
    scriptureRef: nugget.scriptureRef ?? "",
    image: nugget.image ?? null,
    isGold: Boolean(nugget.isGold),
    teaser: nuggetTeaserExcerpt(nugget.keyPrinciple || nugget.marketplaceApplication),
  };
}
