import { GRACE_MS, addMonths, buildPeriods, membershipAt, monthsForCycle } from "./membership-periods";

const at = (iso: string) => Date.parse(iso);
const day = (iso: string) => new Date(iso).toISOString();
const shown = (periods: ReturnType<typeof buildPeriods>) =>
  periods.map((period) => `${period.planSlug} ${new Date(period.startsAt).toISOString().slice(0, 10)}→${new Date(period.endsAt).toISOString().slice(0, 10)}`);

describe("calendar months", () => {
  it("adds whole months and clamps to the end of a short month", () => {
    expect(day(new Date(addMonths(at("2026-01-15T10:00:00Z"), 1)).toISOString())).toBe("2026-02-15T10:00:00.000Z");
    expect(new Date(addMonths(at("2026-01-31T10:00:00Z"), 1)).toISOString()).toBe("2026-02-28T10:00:00.000Z");
    expect(new Date(addMonths(at("2028-01-31T10:00:00Z"), 1)).toISOString()).toBe("2028-02-29T10:00:00.000Z");
    expect(new Date(addMonths(at("2026-11-30T00:00:00Z"), 12)).toISOString()).toBe("2027-11-30T00:00:00.000Z");
    expect(new Date(addMonths(at("2026-12-15T00:00:00Z"), 3)).toISOString()).toBe("2027-03-15T00:00:00.000Z");
  });
  it("knows what each billing cycle buys", () => {
    expect(monthsForCycle("monthly")).toBe(1);
    expect(monthsForCycle("annual")).toBe(12);
    expect(monthsForCycle("free")).toBeNull();
    expect(monthsForCycle("weekly")).toBeNull();
    expect(monthsForCycle(null)).toBeNull();
  });
});

describe("periods from purchases", () => {
  it("one purchase is one period", () => {
    expect(shown(buildPeriods([{ planSlug: "monthly", paidAt: "2026-03-10T00:00:00Z", months: 1 }]))).toEqual(["monthly 2026-03-10→2026-04-10"]);
  });

  it("renewing the same plan early adds the month where the current one ends", () => {
    const periods = buildPeriods([
      { planSlug: "monthly", paidAt: "2026-03-10T00:00:00Z", months: 1 },
      { planSlug: "monthly", paidAt: "2026-04-05T00:00:00Z", months: 1 },
    ]);
    // Paid five days early: nothing is lost, the plan now runs to 10 May.
    expect(shown(periods)).toEqual(["monthly 2026-03-10→2026-05-10"]);
  });

  it("renewing after a lapse starts from the day of payment", () => {
    const periods = buildPeriods([
      { planSlug: "monthly", paidAt: "2026-03-10T00:00:00Z", months: 1 },
      { planSlug: "monthly", paidAt: "2026-06-01T00:00:00Z", months: 1 },
    ]);
    expect(shown(periods)).toEqual(["monthly 2026-03-10→2026-04-10", "monthly 2026-06-01→2026-07-01"]);
  });

  it("a different plan starts now and the time left on the old one resumes afterwards", () => {
    const periods = buildPeriods([
      { planSlug: "annual", paidAt: "2026-01-01T00:00:00Z", months: 12 },
      { planSlug: "top", paidAt: "2026-03-01T00:00:00Z", months: 1 },
    ]);
    expect(shown(periods)).toEqual([
      "annual 2026-01-01→2026-03-01",
      "top 2026-03-01→2026-04-01",
      // 306 days were left on the annual plan on 1 March; they run from 1 April.
      "annual 2026-04-01→2027-02-01",
    ]);
    // Nothing was lost: the total paid time is a year plus a month.
    const total = periods.reduce((sum, period) => sum + period.endsAt - period.startsAt, 0);
    expect(total).toBe(at("2027-01-01T00:00:00Z") - at("2026-01-01T00:00:00Z") + at("2026-04-01T00:00:00Z") - at("2026-03-01T00:00:00Z"));
  });

  it("buying more of the plan in force extends it and moves what is queued behind it", () => {
    const periods = buildPeriods([
      { planSlug: "annual", paidAt: "2026-01-01T00:00:00Z", months: 12 },
      { planSlug: "top", paidAt: "2026-03-01T00:00:00Z", months: 1 },
      { planSlug: "top", paidAt: "2026-03-20T00:00:00Z", months: 1 },
    ]);
    expect(shown(periods)).toEqual(["annual 2026-01-01→2026-03-01", "top 2026-03-01→2026-05-01", "annual 2026-05-01→2027-03-03"]);
  });

  it("the order the purchases are listed in does not matter, only when they were paid", () => {
    const purchases = [
      { planSlug: "top", paidAt: "2026-03-01T00:00:00Z", months: 1 },
      { planSlug: "annual", paidAt: "2026-01-01T00:00:00Z", months: 12 },
    ];
    expect(buildPeriods(purchases)).toEqual(buildPeriods([...purchases].reverse()));
  });

  it("ignores entries that bought no time or have no readable date", () => {
    expect(buildPeriods([
      { planSlug: "monthly", paidAt: "not a date", months: 1 },
      { planSlug: "monthly", paidAt: "2026-03-10T00:00:00Z", months: 0 },
      { planSlug: "monthly", paidAt: "2026-03-10T00:00:00Z", months: 1.5 },
    ])).toEqual([]);
  });
});

describe("the membership at a moment", () => {
  const stacked = buildPeriods([
    { planSlug: "annual", paidAt: "2026-01-01T00:00:00Z", months: 12 },
    { planSlug: "top", paidAt: "2026-03-01T00:00:00Z", months: 1 },
  ]);

  it("no purchases, no membership", () => {
    expect(membershipAt([], Date.now())).toBeNull();
  });

  it("the plan in force is the plan of the period covering now, not the newest purchase", () => {
    expect(membershipAt(stacked, at("2026-02-10T00:00:00Z"))).toMatchObject({ planSlug: "annual", status: "active", tier: "premium" });
    expect(membershipAt(stacked, at("2026-03-15T00:00:00Z"))).toMatchObject({ planSlug: "top", status: "active" });
    // After the top month, the member is back on the annual plan, not on "top" for the rest of the year.
    expect(membershipAt(stacked, at("2026-06-01T00:00:00Z"))).toMatchObject({ planSlug: "annual", status: "active" });
  });

  it("the expiry is always the end of all the paid time", () => {
    for (const moment of ["2026-02-10T00:00:00Z", "2026-03-15T00:00:00Z", "2026-06-01T00:00:00Z"]) {
      expect(membershipAt(stacked, at(moment))!.expiresAt).toBe("2027-02-01T00:00:00.000Z");
    }
  });

  it("says when to look again: at each change of plan, at the end, and at the end of grace", () => {
    expect(membershipAt(stacked, at("2026-02-10T00:00:00Z"))!.recheckAt).toBe("2026-03-01T00:00:00.000Z");
    expect(membershipAt(stacked, at("2026-03-15T00:00:00Z"))!.recheckAt).toBe("2026-04-01T00:00:00.000Z");
    expect(membershipAt(stacked, at("2026-06-01T00:00:00Z"))!.recheckAt).toBe("2027-02-01T00:00:00.000Z");
    expect(membershipAt(stacked, at("2027-02-01T12:00:00Z"))!.recheckAt).toBe("2027-02-04T00:00:00.000Z");
    expect(membershipAt(stacked, at("2027-03-01T00:00:00Z"))!.recheckAt).toBeNull();
  });

  it("three days of grace, then expired and free", () => {
    const end = at("2027-02-01T00:00:00Z");
    expect(membershipAt(stacked, end - 1)).toMatchObject({ status: "active", tier: "premium" });
    expect(membershipAt(stacked, end)).toMatchObject({ status: "grace", tier: "premium", planSlug: "annual" });
    expect(membershipAt(stacked, end + GRACE_MS - 1)).toMatchObject({ status: "grace" });
    expect(membershipAt(stacked, end + GRACE_MS)).toMatchObject({ status: "expired", tier: "free", planSlug: "free" });
  });

  it("a lapsed member who pays again is active from that payment", () => {
    const periods = buildPeriods([
      { planSlug: "monthly", paidAt: "2026-03-10T00:00:00Z", months: 1 },
      { planSlug: "monthly", paidAt: "2026-06-01T00:00:00Z", months: 1 },
    ]);
    expect(membershipAt(periods, at("2026-05-01T00:00:00Z"))).toMatchObject({ status: "expired", tier: "free" });
    expect(membershipAt(periods, at("2026-06-10T00:00:00Z"))).toMatchObject({ status: "active", planSlug: "monthly", expiresAt: "2026-07-01T00:00:00.000Z" });
  });
});
