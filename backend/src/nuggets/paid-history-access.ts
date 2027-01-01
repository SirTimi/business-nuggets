/**
 * All 72 hours of post-expiry grace allow rereading already opened paid Nuggets,
 * never new paid selections. Suspended or cancelled memberships get no grace.
 */
export const PAID_READING_GRACE_MS = 3 * 24 * 60 * 60 * 1000;

export type PaidHistoryMember = {
  accountStatus: string;
  membershipTier: string;
  subscriptionPlan: string | null;
  subscriptionStatus: string | null;
  subscriptionExpiresAt: string | null;
};

function eligible(member: PaidHistoryMember) {
  return member.accountStatus === "active" &&
    member.membershipTier === "premium" &&
    (member.subscriptionStatus === "active" || member.subscriptionStatus === "grace") &&
    Boolean(member.subscriptionPlan && member.subscriptionPlan !== "free");
}

export function hasActivePaidSubscription(member: PaidHistoryMember, now = Date.now()): boolean {
  const expires = Date.parse(member.subscriptionExpiresAt ?? "");
  return eligible(member) && Number.isFinite(expires) && expires > now;
}

export function isPaidSubscriptionInGrace(member: PaidHistoryMember, now = Date.now()): boolean {
  const expires = Date.parse(member.subscriptionExpiresAt ?? "");
  return eligible(member) && Number.isFinite(expires) &&
    expires <= now && now < expires + PAID_READING_GRACE_MS;
}

export function hasPaidReadingAccess(member: PaidHistoryMember, now = Date.now()): boolean {
  return hasActivePaidSubscription(member, now) || isPaidSubscriptionInGrace(member, now);
}

export function paidReadingExpiry(member: PaidHistoryMember): string | null {
  if (!member.subscriptionExpiresAt) return null;
  const expires = Date.parse(member.subscriptionExpiresAt);
  return Number.isFinite(expires) ? new Date(expires + PAID_READING_GRACE_MS).toISOString() : null;
}

/**
 * When the member's paid plan itself ends, or null when no paid plan is
 * running. This is the date to show a member. paidReadingExpiry is three days
 * later: it is when opened Nuggets lock, not when the plan ends.
 */
export function activePlanEnd(member: PaidHistoryMember, now = Date.now()): string | null {
  return hasActivePaidSubscription(member, now) ? member.subscriptionExpiresAt : null;
}

/** Grace only covers previous server-recorded Nugget grants, not new openings. */
export function graceGrantExpiry(
  member: PaidHistoryMember,
  grant: { openedAt: string } | undefined,
  now = Date.now(),
): string | null {
  if (!isPaidSubscriptionInGrace(member, now) || !grant) return null;
  const openedAt = Date.parse(grant.openedAt);
  const expiry = Date.parse(member.subscriptionExpiresAt ?? "");
  return Number.isFinite(openedAt) && openedAt < expiry ? paidReadingExpiry(member) : null;
}

/**
 * A paid member keeps every Nugget they have opened for as long as their paid
 * reading access lasts. Returns when that access ends, or null when this rule
 * does not apply (no paid access, or the Nugget was never opened).
 *
 * This used to require a payment made after the Nugget was opened. Monthly
 * members pay every month, so they kept everything; annual members pay once,
 * so each month's selections vanished when the next month started. The same
 * rule now holds whatever the billing cycle. The monthly allowance still
 * limits how many new Nuggets can be opened each month.
 */
export function keptSelectionExpiry(
  member: PaidHistoryMember,
  grant: { openedAt: string } | undefined,
  now = Date.now(),
): string | null {
  if (!grant || !hasPaidReadingAccess(member, now)) return null;
  return paidReadingExpiry(member);
}
