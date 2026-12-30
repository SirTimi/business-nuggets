import { API_URL } from "@/lib/api";

type GatePlan = {
  active?: boolean;
  billingCycle?: string;
  priceCents?: number;
  currency?: string;
  maxNuggets?: number;
};

function money(cents: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: currency || "NGN",
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(cents / 100);
  } catch {
    return `${currency} ${(cents / 100).toFixed(2)}`;
  }
}

function cheapest(plans: GatePlan[], cycle: string) {
  return plans
    .filter((plan) => plan.billingCycle === cycle)
    .sort((first, second) => Number(first.priceCents) - Number(second.priceCents))[0];
}

/*
 * One line on a locked-Nugget gate saying what access costs, read from the
 * same plans the membership page sells. If the plans cannot be loaded the
 * line is left out; the gate never shows a price it could not confirm.
 */
export default async function GatePlanPrices() {
  let plans: GatePlan[] = [];

  try {
    const response = await fetch(`${API_URL}/payments/plans`, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    const data: unknown = response.ok ? await response.json() : null;
    if (Array.isArray(data)) plans = data.filter((plan) => plan?.active);
  } catch {
    return null;
  }

  const free = plans.find((plan) => plan.billingCycle === "free");
  const paid = plans.filter((plan) => plan.billingCycle !== "free" && Number(plan.priceCents) > 0);
  const monthly = cheapest(paid, "monthly");
  const annual = cheapest(paid, "annual");

  const parts: string[] = [];

  if (free && Number(free.maxNuggets) > 0) {
    parts.push(`Free account: ${free.maxNuggets} Nuggets a month`);
  }

  if (monthly) {
    parts.push(`Premium from ${money(Number(monthly.priceCents), monthly.currency || "NGN")} a month`);
  } else if (annual) {
    parts.push(`Premium from ${money(Number(annual.priceCents), annual.currency || "NGN")} a year`);
  }

  if (parts.length === 0) return null;

  return (
    <p data-gate-prices className="mx-auto mt-6 max-w-[500px] text-[13px] leading-6 text-white/55">
      {parts.join(" · ")}
    </p>
  );
}
