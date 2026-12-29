import { withBibleGroup } from "@/lib/bible-books";
import { API_URL, fetchWithRetry } from "@/lib/api";
import type { Nugget } from "@/types/nugget";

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

  constructor(
    message =
      "This Business Nugget is available to Premium members.",
  ) {
    super(message);
    this.name =
      "PremiumRequiredError";
  }
}

export class NuggetAccessError extends Error {
  code: string;
  nextAvailableAt?: string | null;

  constructor(message: string, code: string, nextAvailableAt?: string | null) {
    super(message);
    this.name = "NuggetAccessError";
    this.code = code;
    this.nextAvailableAt = nextAvailableAt;
  }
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

export async function getPublishedNuggets(
  token?: string | null,
  forward?: ForwardedHeaders,
): Promise<Nugget[]> {
  return (await getPublishedNuggetsWithAccess(token, forward)).nuggets;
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

// Use the backend's access decision rather than trusting stored profile data.
export async function getPublishedNuggetsWithAccess(
  token?: string | null,
  forward?: ForwardedHeaders,
): Promise<{ nuggets: Nugget[]; premium: boolean }> {
  const headers = authHeaders(token, forward);
  const nuggets: Nugget[] = [];
  let page = 1;
  let premium = false;
  while (true) {
    const response = await fetchWithRetry(`${API_URL}/nuggets?limit=100&page=${page}`, {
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
  const { nuggets } = await getPublishedNuggetsWithAccess();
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
      );
    }

    // ACCOUNT_REQUIRED: a guest asked for a Nugget outside the public previews.
    if (["ACCOUNT_REQUIRED", "NUGGET_QUOTA_REACHED", "NUGGET_ACCESS_EXPIRED", "TOPUP_CREDITS_EXHAUSTED", "SUBSCRIPTION_GRACE"].includes(data?.code)) {
      throw new NuggetAccessError(
        data.message || "This nugget is not currently available.",
        data.code,
        data.nextAvailableAt,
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