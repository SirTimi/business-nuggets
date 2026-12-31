/*
 * Followed challenges live on the member's account (the API's
 * /following/challenges). These are the parts of the Follow Challenge button
 * and the account page that need no browser.
 */

export const CHALLENGE_FOLLOWS_PATH = "/api/member/proxy/following/challenges";
export const CHALLENGE_UNFOLLOW_PATH = "/api/member/proxy/following/challenges/unfollow";

/** Where this browser kept challenge follows before they were saved to the account. */
export const LOCAL_CHALLENGE_FOLLOWS_KEY = "followedChallenges";

/** The challenge names in the API's answer ({ challenges: [...] }); empty for anything else. */
export function followedChallengeNames(answer: unknown): string[] {
  const list = (answer as { challenges?: unknown } | null)?.challenges;
  if (!Array.isArray(list)) return [];
  return list.filter((name): name is string => typeof name === "string" && name.trim().length > 0);
}

/** Challenge names are exact: "Cash flow" and "cash flow" are different challenges. */
export function followsChallenge(names: readonly string[], challenge: string): boolean {
  return names.includes(challenge.trim());
}

/** Follows this browser stored before they were saved to the account. */
export function readLocalChallengeFollows(storage: Pick<Storage, "getItem">): string[] {
  try {
    const stored: unknown = JSON.parse(storage.getItem(LOCAL_CHALLENGE_FOLLOWS_KEY) ?? "[]");
    if (!Array.isArray(stored)) return [];
    return [...new Set(stored.filter((name): name is string => typeof name === "string").map((name) => name.trim()).filter(Boolean))];
  } catch {
    return [];
  }
}

/**
 * Browser-only follows the account does not have yet. Capped so a damaged or
 * tampered list cannot turn into a flood of requests.
 */
export function localChallengesToMove(local: readonly string[], onAccount: readonly string[], limit = 20): string[] {
  return local.filter((name) => name.length <= 160 && !onAccount.includes(name)).slice(0, limit);
}

/**
 * What stays in the browser after trying to move follows to the account:
 * the ones that were neither on the account, nor accepted, nor refused for
 * good (a challenge that no longer exists). A request that failed for another
 * reason is kept and tried again on a later visit.
 */
export function localChallengesLeft(local: readonly string[], onAccount: readonly string[], settled: readonly string[]): string[] {
  return local.filter((name) => !onAccount.includes(name) && !settled.includes(name));
}
