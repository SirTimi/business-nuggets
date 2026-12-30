/*
 * One wording for the action line on every Nugget card (Library, topics,
 * challenges, Scripture index, playlists, homepage), so the same Nugget is
 * never "Premium required" on one page and "Listen & Read" on another.
 *
 * The API decides the lock; this only words it.
 */

type CardNugget = {
  isGold?: boolean;
  locked?: boolean;
  accessLocked?: boolean;
  accessAvailable?: boolean;
  accessReason?: string;
  publicPreview?: boolean;
  audioUrl?: string | null;
  nuggetAudioUrl?: string | null;
  musicalAudioUrl?: string | null;
};

export type NuggetCardLock = "open" | "account" | "premium" | "limit" | "renew";

/** True only when the Nugget has a track the visitor could actually play. */
export function nuggetHasAudio(nugget: CardNugget) {
  return Boolean(nugget.nuggetAudioUrl || nugget.audioUrl || nugget.musicalAudioUrl);
}

export function nuggetCardLock(nugget: CardNugget): NuggetCardLock {
  // The API's explicit decision comes first.
  if (nugget.accessReason === "ACCOUNT_REQUIRED") return "account";
  if (nugget.accessReason === "PREMIUM_REQUIRED") return "premium";
  if (nugget.accessReason === "SUBSCRIPTION_GRACE") return "renew";

  // A member's own Nugget, Gold included: either theirs to open now
  // (unopened, or a new period) or out of this month's allowance.
  if (nugget.accessLocked) {
    return nugget.accessAvailable === false ? "limit" : "open";
  }

  // Older responses mark a Gold Nugget locked without saying why.
  if (nugget.locked && nugget.isGold && !nugget.accessReason) return "premium";

  return "open";
}

export function nuggetCardLabel(nugget: CardNugget) {
  const lock = nuggetCardLock(nugget);
  if (lock === "account") return "Free account";
  if (lock === "premium") return "Premium";
  if (lock === "limit") return "Plan limit reached";
  if (lock === "renew") return "Renew to open";
  return nuggetHasAudio(nugget) ? "Listen & Read" : "Read";
}
