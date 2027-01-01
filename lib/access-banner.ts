/**
 * What the bar at the top of an opened Nugget says.
 *
 * Two different moments are involved for a paying member. The plan ends on one
 * date; opened Nuggets stay readable for three more days and lock after that.
 * The bar used to count down to the lock time under the words "subscription
 * access ends in", so a one-month plan bought a minute ago read "33d 23:59:58":
 * the month plus the three days, to the second. A member is told when the plan
 * ends; the three extra days are named only once they have started.
 */
export type AccessBanner =
  | { kind: "plan-date"; label: string; date: string }
  | { kind: "countdown"; label: string; until: number; renew: boolean };

/** In the last days of a plan the date gives way to a countdown with a Renew link. */
export const PLAN_COUNTDOWN_MS = 3 * 24 * 60 * 60 * 1000;

export function accessBanner(input: {
  now: number;
  /** When this page locks. */
  expiresAt: number;
  /** When the paid plan ends; absent for a free member or once the plan has ended. */
  planEndsAt?: string | null;
  grace?: boolean;
  /** Paid reading of a Nugget opened earlier. Without a plan end date, the plan is over. */
  restored?: boolean;
}): AccessBanner {
  const planEnd = Date.parse(input.planEndsAt || "");
  const planOver = Number.isFinite(planEnd) ? planEnd <= input.now : Boolean(input.restored);

  if (input.grace || planOver) {
    return { kind: "countdown", label: "Your plan has ended. You can reread this for", until: input.expiresAt, renew: true };
  }

  if (Number.isFinite(planEnd)) {
    if (planEnd - input.now > PLAN_COUNTDOWN_MS) {
      return {
        kind: "plan-date",
        label: "Your plan runs until",
        date: new Date(planEnd).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }),
      };
    }
    return { kind: "countdown", label: "Your plan ends in", until: planEnd, renew: true };
  }

  return { kind: "countdown", label: "Your access ends in", until: input.expiresAt, renew: false };
}
