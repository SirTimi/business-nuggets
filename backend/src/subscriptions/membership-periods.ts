/*
 * What a member's payments add up to.
 *
 * Every paid purchase buys a number of months of one plan. This file turns a
 * member's purchases into a timeline of periods and reads the membership off
 * that timeline at a given moment. It is plain arithmetic: no database, no
 * clock of its own.
 *
 * The rules:
 *
 * - A purchase of the plan the member is on extends that plan. The new
 *   months are added where its current period ends.
 * - A purchase of a different plan starts now. Whatever time was left on
 *   earlier purchases is not lost: it resumes when the new plan's months are
 *   over. So a member on an annual plan who buys a month of a bigger plan
 *   gets the bigger plan for that month, then the rest of their year.
 * - The plan in force at any moment is the plan of the period covering it.
 *   (Before, the newest purchase's plan applied to the whole remaining time.)
 * - What a purchase bought is fixed when it is paid (its months are stored
 *   on the transaction). Editing a plan afterwards changes nothing here.
 */

export const GRACE_MS = 3 * 24 * 60 * 60 * 1000;

export type Purchase = {
  planSlug: string;
  /** When it was paid. */
  paidAt: string;
  /** Months bought: 1 for a monthly plan, 12 for an annual one, any number for a grant. */
  months: number;
};

export type Period = {
  planSlug: string;
  startsAt: number;
  endsAt: number;
};

export type Membership = {
  /** The plan in force now; during grace, the plan that just ended; "free" once expired. */
  planSlug: string;
  status: "active" | "grace" | "expired";
  tier: "premium" | "free";
  /** When the paid time ends (the end of the last period). */
  expiresAt: string;
  /** The next moment any of the above changes, or null when nothing more will change. */
  recheckAt: string | null;
};

/** `months` calendar months after `time`. 31 January plus one month is the last day of February. */
export function addMonths(time: number, months: number): number {
  const start = new Date(time);
  const target = start.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(start.getUTCFullYear(), target + 1, 0)).getUTCDate();
  return Date.UTC(
    start.getUTCFullYear(), target, Math.min(start.getUTCDate(), lastDay),
    start.getUTCHours(), start.getUTCMinutes(), start.getUTCSeconds(), start.getUTCMilliseconds(),
  );
}

/** The months a billing cycle buys, or null for a cycle that buys no time ("free", unknown). */
export function monthsForCycle(billingCycle: string | null | undefined): number | null {
  if (billingCycle === "monthly") return 1;
  if (billingCycle === "annual") return 12;
  return null;
}

/** The member's periods, in order, after all their purchases. Periods never overlap. */
export function buildPeriods(purchases: readonly Purchase[]): Period[] {
  const ordered = purchases
    .map((purchase) => ({ ...purchase, at: Date.parse(purchase.paidAt) }))
    .filter((purchase) => Number.isFinite(purchase.at) && Number.isInteger(purchase.months) && purchase.months > 0)
    .sort((first, second) => first.at - second.at);

  let periods: Period[] = [];

  for (const purchase of ordered) {
    // What is still ahead at the moment of this purchase.
    const ahead = periods
      .filter((period) => period.endsAt > purchase.at)
      .map((period) => ({ ...period, startsAt: Math.max(period.startsAt, purchase.at) }));
    const elapsed = periods.filter((period) => period.endsAt <= purchase.at);
    const current = ahead[0];

    if (current && current.planSlug === purchase.planSlug) {
      // More of the same plan: add the months where its current period ends,
      // and move anything queued behind it later by the same amount.
      const extendedEnd = addMonths(current.endsAt, purchase.months);
      const shift = extendedEnd - current.endsAt;
      periods = [
        ...elapsed,
        ...periods.filter((period) => period.endsAt > purchase.at).map((period, index) =>
          index === 0
            ? { ...period, endsAt: extendedEnd }
            : { ...period, startsAt: period.startsAt + shift, endsAt: period.endsAt + shift },
        ),
      ];
      continue;
    }

    // A different plan (or nothing running): it starts now. The time left on
    // earlier purchases resumes after it, each for as long as it had left.
    const started: Period = { planSlug: purchase.planSlug, startsAt: purchase.at, endsAt: addMonths(purchase.at, purchase.months) };
    const before = periods
      .filter((period) => period.endsAt > purchase.at && period.startsAt < purchase.at)
      .map((period) => ({ ...period, endsAt: purchase.at }));
    const resumed: Period[] = [];
    let cursor = started.endsAt;
    for (const period of ahead) {
      const left = period.endsAt - period.startsAt;
      resumed.push({ planSlug: period.planSlug, startsAt: cursor, endsAt: cursor + left });
      cursor += left;
    }
    periods = [...elapsed, ...before, started, ...resumed];
  }

  return periods;
}

/** The membership those periods give at `now`, or null when there are none. */
export function membershipAt(periods: readonly Period[], now: number): Membership | null {
  if (periods.length === 0) return null;

  const last = periods[periods.length - 1];
  const expiresAt = new Date(last.endsAt).toISOString();
  const current = periods.find((period) => period.startsAt <= now && now < period.endsAt);

  if (current) {
    return {
      planSlug: current.planSlug,
      status: "active",
      tier: "premium",
      expiresAt,
      // The end of this period: the plan changes there, or the paid time ends.
      recheckAt: new Date(current.endsAt).toISOString(),
    };
  }

  // No period covers this moment: the paid time has not begun, has ended, or
  // (looking back at a past moment) lapsed before a later purchase.
  const ended = [...periods].reverse().find((period) => period.endsAt <= now);
  const upcoming = periods.find((period) => period.startsAt > now);
  const iso = (time: number) => new Date(time).toISOString();

  if (!ended) {
    return { planSlug: "free", status: "expired", tier: "free", expiresAt, recheckAt: upcoming ? iso(upcoming.startsAt) : null };
  }

  const graceEnds = ended.endsAt + GRACE_MS;

  if (now < graceEnds) {
    return {
      planSlug: ended.planSlug,
      status: "grace",
      tier: "premium",
      expiresAt: iso(ended.endsAt),
      recheckAt: iso(upcoming ? Math.min(graceEnds, upcoming.startsAt) : graceEnds),
    };
  }

  return { planSlug: "free", status: "expired", tier: "free", expiresAt: iso(ended.endsAt), recheckAt: upcoming ? iso(upcoming.startsAt) : null };
}
