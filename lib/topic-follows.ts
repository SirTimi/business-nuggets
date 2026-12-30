/*
 * Followed topics live on the member's account (the API's /following/topics).
 * These helpers are the parts of the Follow button that need no browser.
 */

/** The same-origin address of the member's followed topics. */
export const FOLLOWS_PATH = "/api/member/proxy/following/topics";

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function topicNames(saved: unknown): string[] {
  if (!Array.isArray(saved)) return [];
  return saved
    .map((row) => (row && typeof row === "object" ? (row as { topic?: unknown }).topic : row))
    .filter((name): name is string => typeof name === "string" && name.trim().length > 0);
}

/**
 * The topic's name exactly as the account stores it, or null when the account
 * does not follow it. Unfollowing has to send this spelling: the API matches
 * the name exactly, and an older follow may differ in capitals or spacing.
 */
export function storedFollowName(saved: unknown, topic: string): string | null {
  return topicNames(saved).find((name) => same(name, topic)) ?? null;
}

/** Whether the account's saved follows include this topic (case and spacing ignored). */
export function isFollowing(saved: unknown, topic: string): boolean {
  return topicNames(saved).some((name) => same(name, topic));
}

/** Follows this browser stored before they were saved to the account. */
export function readLocalFollows(storage: Pick<Storage, "getItem">): string[] {
  try {
    return topicNames(JSON.parse(storage.getItem("followedTopics") ?? "[]"));
  } catch {
    return [];
  }
}

/**
 * Browser-only follows that the account does not have yet. Capped so a
 * damaged or tampered list cannot turn into a flood of requests.
 */
export function localFollowsToMove(local: string[], saved: unknown, limit = 20): string[] {
  const moved: string[] = [];
  for (const name of local) {
    const tidy = name.trim().slice(0, 160);
    if (!tidy || isFollowing(saved, tidy) || moved.some((done) => same(done, tidy))) continue;
    moved.push(tidy);
    if (moved.length >= limit) break;
  }
  return moved;
}

/**
 * What stays in the browser after an attempt to move follows to the account:
 * every local follow that the account still does not have. A follow whose
 * request failed, or that was past the cap, is kept and tried again on a
 * later visit; nothing is dropped unsaved.
 */
export function localFollowsLeft(local: string[], saved: unknown, moved: string[]): string[] {
  const onAccount = [...topicNames(saved), ...moved];
  const left: string[] = [];
  for (const name of local) {
    const tidy = name.trim();
    if (!tidy || onAccount.some((done) => same(done, tidy)) || left.some((kept) => same(kept, tidy))) continue;
    left.push(tidy);
  }
  return left;
}
