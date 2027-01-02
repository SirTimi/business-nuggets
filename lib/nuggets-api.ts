import { withBibleGroup } from "@/lib/bible-books";
import { API_URL, fetchWithRetry } from "@/lib/api";
import type { Nugget, NuggetGateTeaser } from "@/types/nugget";

type NuggetsApiResponse = {
  data?: Nugget[];
  access?: {
    premium: boolean;
    freeLimit: number | null;
  };
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
};

export class PremiumRequiredError extends Error {
  code = "PREMIUM_REQUIRED";
  /** Title, scripture reference and teaser of the refused Nugget, for the gate. */
  teaser?: NuggetGateTeaser;

  constructor(
    message =
      "This Business Nugget is available to Premium members.",
    teaser?: NuggetGateTeaser,
  ) {
    super(message);
    this.name =
      "PremiumRequiredError";
    this.teaser = teaser;
  }
}

export class NuggetAccessError extends Error {
  code: string;
  nextAvailableAt?: string | null;
  /** Title, scripture reference and teaser of the refused Nugget, for the gate. */
  teaser?: NuggetGateTeaser;

  constructor(message: string, code: string, nextAvailableAt?: string | null, teaser?: NuggetGateTeaser) {
    super(message);
    this.name = "NuggetAccessError";
    this.code = code;
    this.nextAvailableAt = nextAvailableAt;
    this.teaser = teaser;
  }
}

function gateTeaserFrom(value: unknown): NuggetGateTeaser | undefined {
  if (!value || typeof value !== "object") return undefined;
  const teaser = value as Partial<NuggetGateTeaser>;
  if (typeof teaser.slug !== "string" || typeof teaser.title !== "string") return undefined;
  return {
    slug: teaser.slug,
    number: Number(teaser.number) || 0,
    title: teaser.title,
    topic: typeof teaser.topic === "string" ? teaser.topic : "",
    tag: typeof teaser.tag === "string" ? teaser.tag : "",
    scriptureRef: typeof teaser.scriptureRef === "string" ? teaser.scriptureRef : "",
    image: typeof teaser.image === "string" ? teaser.image : null,
    isGold: teaser.isGold === true,
    teaser: typeof teaser.teaser === "string" ? teaser.teaser : "",
  };
}

function resolveToken(
  token?: string | null,
) {
  if (token !== undefined) {
    return token;
  }

  if (
    typeof window !==
    "undefined"
  ) {
    return localStorage.getItem(
      "token",
    );
  }

  return null;
}

/**
 * Server-rendered pages pass `forward`: the visitor's signed IP and user agent
 * (see lib/client-ip.ts), so the API rate-limits the visitor, not this server.
 */
export type ForwardedHeaders = Record<string, string>;

function authHeaders(
  token?: string | null,
  forward?: ForwardedHeaders,
) {
  const resolvedToken =
    resolveToken(token);

  if (!resolvedToken) {
    return forward;
  }

  return {
    ...forward,
    Authorization:
      `Bearer ${resolvedToken}`,
  };
}

function normalizeFeed(
  data: unknown[],
  premium: boolean,
) {
  return data
    .filter(isNugget)
    .map(withBibleGroup)
    .map(
      (nugget) =>
        premium && !nugget.accessLocked
          ? {
              ...nugget,
              isGold: false,
              locked: false,
            }
          : nugget,
    );
}

/* =========================================================
   TYPE CHECK
========================================================= */

function isNugget(value: unknown): value is Nugget {
  if (
    typeof value !== "object" ||
    value === null
  ) {
    return false;
  }

  const nugget = value as Partial<Nugget>;

  return (
    typeof nugget.id === "string" &&
    typeof nugget.slug === "string" &&
    typeof nugget.title === "string"
  );
}

/* =========================================================
   GET ALL PUBLISHED NUGGETS
========================================================= */

/** Narrows a list request in the API, so a page loads only the Nuggets it shows. */
export type NuggetListFilter = {
  topic?: string;
  gold?: boolean;
  featured?: boolean;
  /** Any of these topics / books (exact names, case ignored). */
  topics?: string[];
  books?: string[];
  /** Tagged with this challenge (exact name). */
  challenge?: string;
  /** Only these Nuggets, by slug or by id. An empty list means none. */
  slugs?: string[];
  ids?: string[];
  /** Only Nuggets with a narration track / a musical track. */
  audio?: boolean;
  music?: boolean;
  /** Every word must appear in the title, topic, Scripture, key principle or book. */
  search?: string;
  /** "published-…" goes by publish date; "oldest"/"newest" by Nugget number. */
  sort?: "oldest" | "newest" | "published-oldest" | "published-newest" | "title-asc" | "title-desc";
};

/** The filter as query-string parameters (without a leading "&"). */
export function nuggetListQuery(filter?: NuggetListFilter): string {
  const query = new URLSearchParams();
  if (!filter) return "";
  if (filter.topic) query.append("topic", filter.topic);
  for (const topic of filter.topics ?? []) query.append("topic", topic);
  for (const book of filter.books ?? []) query.append("book", book);
  if (filter.challenge) query.set("challenge", filter.challenge);
  if (filter.slugs) query.set("slugs", filter.slugs.join(","));
  if (filter.ids) query.set("ids", filter.ids.join(","));
  if (filter.audio) query.set("audio", "true");
  if (filter.music) query.set("music", "true");
  if (typeof filter.gold === "boolean") query.set("gold", String(filter.gold));
  if (typeof filter.featured === "boolean") query.set("featured", String(filter.featured));
  if (filter.search?.trim()) query.set("search", filter.search.trim());
  if (filter.sort) query.set("sort", filter.sort);
  return query.toString();
}

export type NuggetPage = {
  nuggets: Nugget[];
  total: number;
  totalPages: number;
  page: number;
  premium: boolean;
};

/**
 * One page of the list, filtered, searched, sorted and counted by the API.
 * This is what a page with paging uses instead of loading the catalogue.
 */
export async function getNuggetPage(
  options: { page?: number; limit?: number; filter?: NuggetListFilter },
  token?: string | null,
  forward?: ForwardedHeaders,
): Promise<NuggetPage> {
  const page = Math.max(1, Math.trunc(options.page ?? 1));
  const limit = Math.max(1, Math.trunc(options.limit ?? 12));
  const extra = nuggetListQuery(options.filter);
  const response = await fetchWithRetry(`${API_URL}/nuggets?limit=${limit}&page=${page}${extra ? `&${extra}` : ""}`, {
    cache: "no-store",
    headers: authHeaders(token, forward),
  });
  if (!response.ok) throw new Error(`Could not load nuggets: ${response.status}`);
  const envelope = (await response.json()) as NuggetsApiResponse;
  const premium = envelope?.access?.premium === true;
  const data = Array.isArray(envelope?.data) ? envelope.data : [];
  const total = Number(envelope?.pagination?.total) || 0;
  return {
    nuggets: normalizeFeed(data, premium),
    total,
    totalPages: Math.max(1, Number(envelope?.pagination?.totalPages) || 1),
    page,
    premium,
  };
}

/**
 * Specific Nuggets by slug or id (a playlist, a collection, saved items),
 * however many there are: asked for in groups of 100.
 */
export async function getNuggetsByKeys(
  keys: { slugs?: string[]; ids?: string[] },
  token?: string | null,
  forward?: ForwardedHeaders,
): Promise<Nugget[]> {
  const kind = keys.slugs ? "slugs" : "ids";
  const wanted = [...new Set((keys.slugs ?? keys.ids ?? []).filter(Boolean))];
  const found: Nugget[] = [];
  for (let start = 0; start < wanted.length; start += 100) {
    const group = wanted.slice(start, start + 100);
    const { nuggets } = await getNuggetPage({ limit: 100, filter: { [kind]: group } }, token, forward);
    found.push(...nuggets);
  }
  return found;
}

/**
 * The Nuggets a member's own lists point at (saved items, history, a
 * playlist, a folder). The lists store a Nugget's id; a few older rows stored
 * its slug, so anything not found by id is tried as a slug.
 */
export async function getNuggetsForRecords(
  nuggetIds: Array<string | null | undefined>,
  token?: string | null,
  forward?: ForwardedHeaders,
): Promise<Nugget[]> {
  const wanted = [...new Set(nuggetIds.map((id) => String(id ?? "").trim()).filter(Boolean))];
  if (wanted.length === 0) return [];
  const byId = await getNuggetsByKeys({ ids: wanted }, token, forward);
  const found = new Set(byId.map((nugget) => String(nugget.id)));
  const missing = wanted.filter((id) => !found.has(id));
  if (missing.length === 0) return byId;
  const bySlug = await getNuggetsByKeys({ slugs: missing }, token, forward).catch(() => []);
  return [...byId, ...bySlug];
}

/**
 * The Nuggets the API recommends to the signed-in member (the newest, for a
 * visitor), best first. The ranking used to run here on a downloaded copy of
 * every Nugget.
 */
export async function getRecommendedNuggets(
  limit = 4,
  token?: string | null,
  forward?: ForwardedHeaders,
): Promise<Nugget[]> {
  const response = await fetchWithRetry(`${API_URL}/nuggets/recommended?limit=${Math.max(1, Math.trunc(limit))}`, {
    cache: "no-store",
    headers: authHeaders(token, forward),
  });
  if (!response.ok) throw new Error(`Could not load recommendations: ${response.status}`);
  const envelope = (await response.json()) as NuggetsApiResponse;
  return normalizeFeed(Array.isArray(envelope?.data) ? envelope.data : [], envelope?.access?.premium === true);
}

export type BookCount = { book: string; count: number };

/** The topics published Nuggets use, A to Z. Onboarding and preferences offer these. */
export async function getCurrentTopicNames(): Promise<string[]> {
  const response = await fetchWithRetry(`${API_URL}/nuggets/summary`, { cache: "no-store" });
  if (!response.ok) throw new Error(`Could not load the current topics: ${response.status}`);
  const data = await response.json();
  const names: string[] = Array.isArray(data?.topics)
    ? data.topics.map((row: { topic?: unknown }) => (typeof row?.topic === "string" ? row.topic.trim() : "")).filter(Boolean)
    : [];
  return [...new Set(names)].sort((a, b) => a.localeCompare(b));
}

/** The published total and how many Nuggets each book has. */
export async function getNuggetSummary(): Promise<{ total: number; books: BookCount[] }> {
  const response = await fetchWithRetry(`${API_URL}/nuggets/summary`, { cache: "no-store" });
  if (!response.ok) throw new Error(`Could not load the library summary: ${response.status}`);
  const data = await response.json();
  return {
    total: Number(data?.total) || 0,
    books: Array.isArray(data?.books)
      ? data.books.filter((row: BookCount) => typeof row?.book === "string").map((row: BookCount) => ({ book: row.book, count: Number(row.count) || 0 }))
      : [],
  };
}

export type ChallengeSummary = { name: string; slug: string; count: number; firstTitle?: string; topic?: string };

/** One page of challenges with their Nugget counts, most used first. */
export async function getChallengePage(options: { search?: string; topics?: string[]; offset?: number; limit?: number } = {}): Promise<{ total: number; items: ChallengeSummary[] }> {
  const query = new URLSearchParams({ offset: String(options.offset ?? 0), limit: String(options.limit ?? 24) });
  if (options.search?.trim()) query.set("search", options.search.trim());
  // Stored topic names, as the catalogue gives them: one name on screen can stand for several.
  for (const topic of options.topics ?? []) query.append("topic", topic);
  const response = await fetchWithRetry(`${API_URL}/nuggets/challenges?${query.toString()}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`Could not load challenges: ${response.status}`);
  const data = await response.json();
  return { total: Number(data?.total) || 0, items: Array.isArray(data?.items) ? data.items : [] };
}

/** The challenge a page address stands for, or null when there is none. */
export async function getChallengeBySlug(slug: string): Promise<ChallengeSummary | null> {
  const response = await fetchWithRetry(`${API_URL}/nuggets/challenges/${encodeURIComponent(slug)}`, { cache: "no-store" });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Could not load the challenge: ${response.status}`);
  const data = await response.json();
  return typeof data?.name === "string" ? data : null;
}

export async function getPublishedNuggets(
  token?: string | null,
  forward?: ForwardedHeaders,
  filter?: NuggetListFilter,
): Promise<Nugget[]> {
  return (await getPublishedNuggetsWithAccess(token, forward, filter)).nuggets;
}

// Read the same authoritative access flag as the Library without downloading every page.
export async function hasPremiumNuggetAccess(token: string | null, forward?: ForwardedHeaders): Promise<boolean> {
  if (!token) return false;
  const response = await fetchWithRetry(`${API_URL}/nuggets?limit=1&page=1`, {
    cache: "no-store",
    headers: authHeaders(token, forward),
  });
  if (!response.ok) throw new Error(`Could not verify Premium access: ${response.status}`);
  const result: NuggetsApiResponse = await response.json();
  if (typeof result?.access?.premium !== "boolean") {
    throw new Error("Could not verify Premium access.");
  }
  return result.access.premium;
}

/** The API serves at most this many cards per page; an older API simply caps it lower. */
const CATALOGUE_PAGE_SIZE = 500;

/*
 * The visitor homepage shows nine cards and a total. One small request gets
 * both: the API puts the Nuggets a guest can open first and reports how many
 * are published. It used to download the whole catalogue for this.
 */
export async function getVisitorHomeNuggets(
  forward?: ForwardedHeaders,
  count = 9,
  options: {
    /** Reuse the answer for this many seconds instead of asking on every visit. */
    reuseForSeconds?: number;
    /** Give up on one attempt after this long, so a silent API cannot hang the caller. */
    timeoutMs?: number;
    /** How many times to try before giving up (default 3). */
    attempts?: number;
  } = {},
): Promise<{ nuggets: Nugget[]; total: number | null }> {
  const { reuseForSeconds, timeoutMs, attempts } = options;
  const url = `${API_URL}/nuggets?limit=${count}&page=1&previewFirst=true`;
  // A fresh timeout for every attempt.
  const init = () => ({
    ...(reuseForSeconds ? { next: { revalidate: reuseForSeconds } } : { cache: "no-store" as const }),
    ...(timeoutMs ? { signal: AbortSignal.timeout(timeoutMs) } : {}),
    headers: authHeaders(undefined, forward),
  });
  let response: Response | undefined;
  let lastError: unknown;
  for (let attempt = 1; attempt <= (attempts ?? 3) && !response; attempt += 1) {
    try {
      response = await fetchWithRetry(url, init(), 1);
      if (!response.ok && response.status >= 500 && attempt < (attempts ?? 3)) response = undefined;
    } catch (error) {
      lastError = error;
    }
  }
  if (!response) throw lastError ?? new Error("Could not load nuggets");
  if (!response.ok) throw new Error(`Could not load nuggets: ${response.status}`);
  const result: unknown = await response.json();
  if (!result || typeof result !== "object" || !("data" in result)) return { nuggets: [], total: null };
  const envelope = result as NuggetsApiResponse;
  if (!Array.isArray(envelope.data)) return { nuggets: [], total: null };
  const total = Number(envelope.pagination?.total);
  return {
    nuggets: normalizeFeed(envelope.data, false),
    total: Number.isFinite(total) ? total : null,
  };
}

// Use the backend's access decision rather than trusting stored profile data.
export async function getPublishedNuggetsWithAccess(
  token?: string | null,
  forward?: ForwardedHeaders,
  filter?: NuggetListFilter,
): Promise<{ nuggets: Nugget[]; premium: boolean }> {
  const headers = authHeaders(token, forward);
  const narrowed = nuggetListQuery(filter);
  const extra = narrowed ? `&${narrowed}` : "";
  const nuggets: Nugget[] = [];
  let page = 1;
  let premium = false;
  while (true) {
    // Pages are card fields only, so large pages are cheap: two requests cover the catalogue.
    const response = await fetchWithRetry(`${API_URL}/nuggets?limit=${CATALOGUE_PAGE_SIZE}&page=${page}${extra}`, {
      cache: "no-store",
      headers,
    });
    if (!response.ok) throw new Error(`Could not load nuggets: ${response.status}`);
    const result: unknown = await response.json();
    if (Array.isArray(result)) return { nuggets: normalizeFeed(result, false), premium: false };
    if (!result || typeof result !== "object" || !("data" in result)) return { nuggets, premium };
    const envelope = result as NuggetsApiResponse;
    if (!Array.isArray(envelope.data)) return { nuggets, premium };
    premium = envelope.access?.premium === true;
    nuggets.push(...normalizeFeed(envelope.data, premium));
    if (!envelope.pagination?.hasNextPage || page >= envelope.pagination.totalPages || !envelope.data.length) break;
    page += 1;
  }
  return { nuggets, premium };
}


// Only queue audio that the current visitor is already allowed to play.
// The API decides that: a Nugget the visitor may not open arrives locked and without audio.
export async function getPlayableAudioNuggets(kind: "nugget" | "music"): Promise<Nugget[]> {
  // Only Nuggets that have this kind of track are asked for, not the catalogue.
  const { nuggets } = await getPublishedNuggetsWithAccess(undefined, undefined, kind === "nugget" ? { audio: true } : { music: true });
  return nuggets.filter(item =>
    !item.locked && !item.accessLocked &&
    (!item.accessExpiresAt || Date.parse(item.accessExpiresAt) > Date.now()) &&
    Boolean(kind === "nugget" ? item.nuggetAudioUrl : item.audioUrl)
  );
}

/* =========================================================
   GET ONE NUGGET BY SLUG / ID
========================================================= */

export async function getNuggetBySlugFromApi(
  slug: string,
  token?: string | null,
  forward?: ForwardedHeaders,
): Promise<Nugget | null> {
  const response = await fetch(
    `${API_URL}/nuggets/${encodeURIComponent(slug)}`,
    {
      cache: "no-store",
      headers:
        authHeaders(token, forward),
    },
  );

  if (response.status === 404) {
    return null;
  }

  if (response.status === 403) {
    const data =
      await response
        .json()
        .catch(() => ({}));

    if (
      data?.code ===
      "PREMIUM_REQUIRED"
    ) {
      throw new PremiumRequiredError(
        data.message,
        gateTeaserFrom(data.nugget),
      );
    }

    // ACCOUNT_REQUIRED: a guest asked for a Nugget outside the public previews.
    if (["ACCOUNT_REQUIRED", "NUGGET_QUOTA_REACHED", "NUGGET_ACCESS_EXPIRED", "TOPUP_CREDITS_EXHAUSTED", "SUBSCRIPTION_GRACE"].includes(data?.code)) {
      throw new NuggetAccessError(
        data.message || "This nugget is not currently available.",
        data.code,
        data.nextAvailableAt,
        gateTeaserFrom(data.nugget),
      );
    }
  }

  if (!response.ok) {
    throw new Error(
      `Could not load nugget: ${response.status}`,
    );
  }

  const result: unknown =
    await response.json();

  if (isNugget(result)) {
    return withBibleGroup(result);
  }

  if (
    typeof result === "object" &&
    result !== null &&
    "data" in result
  ) {
    const data = (
      result as { data?: unknown }
    ).data;

    if (isNugget(data)) {
      return withBibleGroup(data);
    }
  }

  return null;
}