import { activePlanEnd, hasActivePaidSubscription, hasPaidReadingAccess, isPaidSubscriptionInGrace, graceGrantExpiry, paidReadingExpiry, keptSelectionExpiry, type PaidHistoryMember } from "./paid-history-access";

const now = Date.parse("2026-11-23T12:00:00Z");
const member: PaidHistoryMember = {
  accountStatus: "active", membershipTier: "premium",
  subscriptionPlan: "premium-monthly", subscriptionStatus: "active",
  subscriptionExpiresAt: "2026-12-20T00:00:00Z",
};
const priorGrant = { openedAt: "2026-11-10T10:00:00Z" };

describe("a paid member keeps what they have opened", () => {
  it("keeps a Nugget opened before the latest payment (a monthly member who renewed)", () => {
    expect(keptSelectionExpiry(member, priorGrant, now)).toBe("2026-12-23T00:00:00.000Z");
  });
  it("keeps a Nugget opened after the only payment (an annual member, months into the year)", () => {
    const annual = { ...member, subscriptionPlan: "premium-annual", subscriptionExpiresAt: "2027-11-01T00:00:00Z" };
    // Paid once on 1 Nov 2026; opened on the 10th; still theirs however many monthly periods pass.
    expect(keptSelectionExpiry(annual, priorGrant, now)).toBe("2027-11-04T00:00:00.000Z");
    expect(keptSelectionExpiry(annual, priorGrant, Date.parse("2027-06-15T00:00:00Z"))).toBe("2027-11-04T00:00:00.000Z");
  });
  it("applies only to Nuggets the member has actually opened", () => {
    expect(keptSelectionExpiry(member, undefined, now)).toBeNull();
  });
  it("ends with the paid access: expired, suspended, cancelled or free members keep nothing", () => {
    expect(keptSelectionExpiry({ ...member, subscriptionExpiresAt: "2026-11-01T00:00:00Z" }, priorGrant, now)).toBeNull();
    expect(keptSelectionExpiry({ ...member, accountStatus: "suspended" }, priorGrant, now)).toBeNull();
    expect(keptSelectionExpiry({ ...member, subscriptionStatus: "cancelled" }, priorGrant, now)).toBeNull();
    expect(keptSelectionExpiry({ ...member, membershipTier: "free" }, priorGrant, now)).toBeNull();
    expect(keptSelectionExpiry({ ...member, subscriptionPlan: "free" }, priorGrant, now)).toBeNull();
  });
  it("requires an unexpired paid subscription for Premium access", () => {
    expect(hasActivePaidSubscription(member, now)).toBe(true);
    expect(hasActivePaidSubscription({ ...member, subscriptionExpiresAt: "2026-11-01T00:00:00Z" }, now)).toBe(false);
  });
});

describe("three-day paid expiry grace", () => {
  const expiry = Date.parse("2026-12-20T00:00:00Z");
  it("preserves paid reading access for precisely 72 hours after subscription expiry", () => {
    expect(isPaidSubscriptionInGrace(member, expiry - 1)).toBe(false);
    expect(isPaidSubscriptionInGrace(member, expiry)).toBe(true);
    expect(hasActivePaidSubscription(member, expiry)).toBe(false);
    expect(hasPaidReadingAccess(member, expiry + 72 * 3600_000 - 1)).toBe(true);
    expect(hasPaidReadingAccess(member, expiry + 72 * 3600_000)).toBe(false);
    expect(paidReadingExpiry(member)).toBe("2026-12-23T00:00:00.000Z");
  });
  it("allows rereading already opened Nuggets but not brand new selections", () => {
    expect(graceGrantExpiry(member, priorGrant, expiry + 1000)).toBe("2026-12-23T00:00:00.000Z");
    expect(graceGrantExpiry(member, undefined, expiry + 1000)).toBeNull();
    expect(graceGrantExpiry(member, { openedAt: "2026-12-21T00:00:00Z" }, expiry + 1000)).toBeNull();
  });
  it("does not provide grace to suspended, cancelled, or free accounts", () => {
    for (const invalid of [
      { accountStatus: "suspended" },
      { subscriptionStatus: "cancelled" },
      { membershipTier: "free" },
      { subscriptionPlan: "free" },
    ]) {
      expect(hasPaidReadingAccess({ ...member, ...invalid }, expiry + 1000)).toBe(false);
    }
  });
});

describe("the date a member is shown", () => {
  const expiry = Date.parse("2026-12-20T00:00:00Z");
  it("is when the plan ends, three days before opened Nuggets lock", () => {
    expect(activePlanEnd(member, now)).toBe("2026-12-20T00:00:00Z");
    expect(Date.parse(paidReadingExpiry(member)!) - Date.parse(activePlanEnd(member, now)!)).toBe(72 * 3600_000);
  });
  it("is absent once the plan has ended, for a free member, and for a cancelled plan", () => {
    expect(activePlanEnd(member, expiry)).toBeNull();
    expect(activePlanEnd({ ...member, membershipTier: "free", subscriptionPlan: "free" }, now)).toBeNull();
    expect(activePlanEnd({ ...member, subscriptionStatus: "cancelled" }, now)).toBeNull();
  });
});
