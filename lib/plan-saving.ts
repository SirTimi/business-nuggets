type PricedPlan = {
  name: string;
  billingCycle?: string | null;
  priceCents: number;
  currency?: string | null;
  maxNuggets?: number | null;
};

/**
 * What a year on an annual plan saves against twelve months of the monthly plan
 * of the same name and allowance. Zero when there is no such monthly plan or
 * the annual one is not cheaper: a saving is only claimed for like against like.
 */
export function annualSaving(plan: PricedPlan, plans: readonly PricedPlan[]): { saving: number; monthlyYear: number } {
  if (plan.billingCycle !== "annual") return { saving: 0, monthlyYear: 0 };
  const monthly = plans.find(other =>
    other.billingCycle === "monthly" &&
    other.name.trim().toLowerCase() === plan.name.trim().toLowerCase() &&
    (other.currency || "") === (plan.currency || "") &&
    (other.maxNuggets ?? null) === (plan.maxNuggets ?? null));
  if (!monthly) return { saving: 0, monthlyYear: 0 };
  const monthlyYear = monthly.priceCents * 12;
  return { saving: Math.max(0, monthlyYear - plan.priceCents), monthlyYear };
}

/**
 * The plan the owner wants pointed out on the plans page.
 * shortcut: matched by name, so renaming the plan in Admin drops the badge; give plans a "recommended" switch in Admin if that happens.
 */
export function isRecommendedPlan(plan: { name: string }): boolean {
  return plan.name.trim().toLowerCase() === "premium reader";
}
