/** What the account says about a member's plan. */
export type MembershipFacts = {
  membershipTier?: string | null;
  subscriptionPlan?: string | null;
  subscriptionStatus?: string | null;
  subscriptionExpiresAt?: string | null;
};

/** After a paid plan ends, the member can still reread what they opened for this long. */
export const GRACE_MS = 72 * 60 * 60 * 1000;

export type MembershipState = "free" | "paid" | "grace";

/**
 * Whether the member is on a paid plan, in the three days after one ended, or
 * on free access. The same rule the Membership page applies.
 */
export function membershipState(user: MembershipFacts | null | undefined, now = Date.now()): MembershipState {
  const expiry = Date.parse(user?.subscriptionExpiresAt || "");
  const hasPaidPlan = user?.membershipTier?.toLowerCase() === "premium" &&
    user?.subscriptionPlan !== "free" &&
    user?.subscriptionStatus !== "cancelled" &&
    user?.subscriptionStatus !== "revoked";

  if (!hasPaidPlan || !Number.isFinite(expiry) || now >= expiry + GRACE_MS) return "free";
  return now >= expiry ? "grace" : "paid";
}

/** "3 February 2027" — written out, so 03/02 is not read as March by one reader and February by another. */
export function longDate(value: string | null | undefined): string {
  const time = Date.parse(value || "");
  if (!Number.isFinite(time)) return "";
  return new Date(time).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}
