"use client";

import {
  useEffect,
  useState,
} from "react";

import {
  Check,
  Lock,
} from "lucide-react";

import styles from "@/app/membership/membership.module.css";

import { loginFor } from "@/lib/auth-return";
import { API_URL } from "@/lib/api";
import { annualSaving, isRecommendedPlan } from "@/lib/plan-saving";

type SubscriptionPlan = {
  id: number;
  slug: string;
  name: string;
  priceCents: number;
  currency: string;
  billingCycle: string;
  features: readonly string[];
  active: boolean;
  displayOrder: number;
  maxNuggets?: number;
};

export default function PremiumCheckout({
  isPremium,
  currentPlan,
}: {
  isPremium: boolean;
  currentPlan?: string | null;
}) {
  const [retryCount, setRetryCount] = useState(0);
  const [billingView, setBillingView] = useState<"monthly" | "annual">("monthly");
  const [plans, setPlans] =
    useState<SubscriptionPlan[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [payingSlug, setPayingSlug] =
    useState<string | null>(null);
  // "Renew automatically" at checkout. Never on by default.
  const [autoRenew, setAutoRenew] = useState(false);

  const [error, setError] =
    useState("");

  useEffect(() => {
    let mounted = true;

    async function loadPlans() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(
          `${API_URL}/payments/plans`,
          {
            cache: "no-store",
          },
        );

        const data = await response
          .json()
          .catch(() => []);

        if (!response.ok) {
          throw new Error(
            data?.message ||
              "Could not load payment plans.",
          );
        }

        if (!mounted) {
          return;
        }

        if (Array.isArray(data) && !data.some((plan) => plan?.active && plan?.billingCycle === "monthly") && data.some((plan) => plan?.active && plan?.billingCycle === "annual")) setBillingView("annual");
        setPlans(
          Array.isArray(data)
            ? data.filter(
                (plan) =>
                  plan?.active !== false &&
                  Number(plan?.priceCents) > 0 &&
                  plan?.billingCycle !== "free",
              )
            : [],
        );
      } catch (err) {
        if (!mounted) {
          return;
        }

        setError(
          err instanceof Error
            ? err.message
            : "Could not load payment plans.",
        );
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    void loadPlans();

    return () => {
      mounted = false;
    };
  }, [retryCount]);

  async function startCheckout(
    planSlug: string,
  ) {
    const token =
      localStorage.getItem("token");

    if (!token) {
      window.location.assign(loginFor(`/membership?plan=${encodeURIComponent(planSlug)}#plans`));
      return;
    }

    setPayingSlug(planSlug);
    setError("");

    try {
      const response = await fetch(
        `${API_URL}/payments/initialize`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            planSlug,
            autoRenew,
          }),
        },
      );

      const data = await response
        .json()
        .catch(() => ({}));

      if (response.status === 401) {
        window.location.assign(loginFor(`/membership?plan=${encodeURIComponent(planSlug)}#plans`));
        return;
      }
      if (
        !response.ok ||
        !data.authorizationUrl
      ) {
        throw new Error(
          data.message ||
            "Could not start payment.",
        );
      }

      window.location.assign(
        data.authorizationUrl,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not start payment.",
      );
      setPayingSlug(null);
    }
  }

  const shown = plans.filter(plan => plan.billingCycle === billingView);

  return (
    <section id="plans" className={styles.plans}>
      <div className={styles.plansHead}>
        <h2>{isPremium ? "Renew or change your plan" : "Compare plans"}</h2>
        {plans.length > 0 && (
          <div className={styles.toggle} role="group" aria-label="Choose a billing period">
            {(["monthly", "annual"] as const).map(cycle => (
              <button type="button" key={cycle} onClick={() => setBillingView(cycle)} aria-pressed={billingView === cycle}>
                {cycle === "monthly" ? "Monthly" : "Annual"}
              </button>
            ))}
          </div>
        )}
      </div>

      {isPremium && (
        <p className={styles.note}>
          Your current plan stays active. You can renew it below, or move to Annual whenever you want.
        </p>
      )}

      {error && <div role="alert" className={styles.alert} style={{ marginTop: 0, marginBottom: 20 }}>{error}</div>}

      {!loading && (error || plans.length === 0) && (
        <button type="button" onClick={() => setRetryCount(value => value + 1)} className={styles.retry}>Retry loading plans</button>
      )}

      {loading ? (
        <div className={styles.grid}>
          {[1, 2].map(item => <div key={item} className={`animate-pulse ${styles.skeleton}`} />)}
        </div>
      ) : plans.length === 0 ? (
        <div className={styles.empty}>
          <h3>No paid plan is available yet</h3>
          Membership plans are temporarily unavailable. Please try again shortly.
        </div>
      ) : (
        <>
          <div className={styles.grid}>
            {shown.map(plan => {
              const isCurrentPlan = isPremium && currentPlan === plan.slug;
              const saved = annualSaving(plan, plans);
              const recommended = isRecommendedPlan(plan);

              return (
                <article key={plan.id} className={`${styles.plan} ${recommended ? styles.dark : ""}`}>
                  <div className={styles.planName}>
                    <h3>{plan.name}</h3>
                    {/* "Current Plan" says more than "Recommended" on the plan the member already has. */}
                    {isCurrentPlan ? <span className={styles.badge}>Current Plan</span>
                      : recommended && <span className={styles.badge}>Recommended</span>}
                  </div>

                  <p className={styles.price}>
                    <strong>{formatMoney(plan.priceCents, plan.currency)}</strong>
                    / {plan.billingCycle === "annual" ? "year" : "month"}
                  </p>

                  {saved.saving > 0 && (
                    <p className={styles.saving}>
                      Save {formatMoney(saved.saving, plan.currency)} a year: {formatMoney(plan.priceCents, plan.currency)} instead of {formatMoney(saved.monthlyYear, plan.currency)} paid monthly
                    </p>
                  )}

                  <ul className={styles.features}>
                    {typeof plan.maxNuggets === "number" && (
                      <li><Check size={24} strokeWidth={3} aria-hidden="true" />{plan.maxNuggets} nuggets per month</li>
                    )}
                    {plan.features.map(feature => (
                      <li key={feature}><Check size={24} strokeWidth={3} aria-hidden="true" />{feature}</li>
                    ))}
                  </ul>

                  <button type="button" disabled={payingSlug !== null} onClick={() => startCheckout(plan.slug)} className={styles.choose}>
                    {payingSlug === plan.slug
                      ? "Opening Paystack..."
                      : isCurrentPlan ? "Renew " + plan.name
                      : isPremium && plan.billingCycle === "annual"
                        ? `Upgrade to ${plan.name}`
                        : `Choose ${plan.name}`}
                  </button>
                </article>
              );
            })}
          </div>
          {shown.length === 0 && <p className={styles.empty}>No {billingView} plans are currently available.</p>}

          {/* Off unless the member ticks it: a card is only kept and charged again when they ask for that. */}
          <label className={styles.renew}>
            <input type="checkbox" checked={autoRenew} onChange={event => setAutoRenew(event.target.checked)} />
            <span>
              <strong>Renew automatically</strong>
              Cards only. We email you 7 days before charging your card at the current price, one day before your plan
              ends. Turn this off anytime.
            </span>
          </label>

          <p className={styles.secure}>
            <Lock size={22} aria-hidden="true" />
            Pay securely with Paystack. Access starts when payment is confirmed.
          </p>
        </>
      )}
    </section>
  );
}

function formatMoney(
  cents: number,
  currency: string,
) {
  try {
    return new Intl.NumberFormat(
      "en-NG",
      {
        style: "currency",
        currency: currency || "USD",
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      },
    ).format(cents / 100);
  } catch {
    return `${currency} ${(cents / 100).toFixed(2)}`;
  }
}
