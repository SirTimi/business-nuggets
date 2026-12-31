import { of } from "rxjs";

import { DueJobsInterceptor } from "./due-jobs.interceptor";

describe("checking for due work when a request arrives", () => {
  const runs = { schedules: 0, campaigns: 0, members: 0, renewals: 0 };
  const interceptor = () =>
    new DueJobsInterceptor(
      { processDueSchedules: async () => { runs.schedules += 1; } } as any,
      { processDueCampaigns: async () => { runs.campaigns += 1; } } as any,
      { refreshDueMembers: async () => { runs.members += 1; } } as any,
      { processDueRenewals: async () => { runs.renewals += 1; } } as any,
    );
  const settle = () => new Promise((resolve) => setImmediate(resolve));

  beforeEach(() => { runs.schedules = 0; runs.campaigns = 0; runs.members = 0; runs.renewals = 0; });

  it("starts every check on the first request and lets the request carry on", async () => {
    const handled = { count: 0 };
    const result = interceptor().intercept({} as any, { handle: () => { handled.count += 1; return of("answer"); } });
    expect(handled.count).toBe(1);
    await expect(new Promise((resolve) => result.subscribe(resolve))).resolves.toBe("answer");
    await settle();
    expect(runs).toEqual({ schedules: 1, campaigns: 1, members: 1, renewals: 1 });
  });

  it("starts them at most once a minute however many requests arrive", async () => {
    const one = interceptor();
    const start = Date.now();
    expect(one.startIfDue(start)).toBe(true);
    expect(one.startIfDue(start + 1_000)).toBe(false);
    expect(one.startIfDue(start + 59_000)).toBe(false);
    expect(one.startIfDue(start + 60_000)).toBe(true);
    await settle();
    expect(runs).toEqual({ schedules: 2, campaigns: 2, members: 2, renewals: 2 });
  });

  it("a failing check never fails the request or the other check", async () => {
    const failing = new DueJobsInterceptor(
      { processDueSchedules: async () => { throw new Error("database down"); } } as any,
      { processDueCampaigns: async () => { runs.campaigns += 1; } } as any,
      { refreshDueMembers: async () => { runs.members += 1; } } as any,
      { processDueRenewals: async () => { runs.renewals += 1; } } as any,
    );
    (failing as any).logger = { error: () => undefined };
    expect(() => failing.intercept({} as any, { handle: () => of("answer") })).not.toThrow();
    await settle();
    expect(runs.campaigns).toBe(1);
  });
});
