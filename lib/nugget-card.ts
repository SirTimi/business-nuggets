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

export type NuggetCardLock = "open" | "account" | "premium" | "limit";

/** True only when the Nugget has a track the visitor could actually play. */
export function nuggetHasAudio(nugget: CardNugget) {
  return Boolean(nugget.nuggetAudioUrl || nugget.audioUrl || nugget.musicalAudioUrl);
}

export function nuggetCardLock(nugget: CardNugget): NuggetCardLock {
  if (nugget.accessReason === "ACCOUNT_REQUIRED") return "account";
  if (nugget.accessReason === "PREMIUM_REQUIRED") return "premium";
  if ((nugget.locked || nugget.accessLocked) && nugget.isGold) return "premium";
  if (nugget.accessLocked && nugget.accessAvailable === false) return "limit";
  return "open";
}

export function nuggetCardLabel(nugget: CardNugget) {
  const lock = nuggetCardLock(nugget);
  if (lock === "account") return "Free account";
  if (lock === "premium") return "Premium";
  if (lock === "limit") return "Plan limit reached";
  return nuggetHasAudio(nugget) ? "Listen & Read" : "Read";
}
