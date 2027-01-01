"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Crown } from "lucide-react";

import { API_URL } from "@/lib/api";
import { longDate, membershipState, type MembershipFacts } from "@/lib/membership-status";

type Plan = { slug?: string; name?: string };

/**
 * The member's current plan, shown in Account Settings, with the way to the
 * Membership page where plans are bought, renewed and managed.
 */
export default function PlanSummary() {
  const [user, setUser] = useState<MembershipFacts | null>(null);
  const [planName, setPlanName] = useState("");
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const response = await fetch("/api/member/auth/session", { cache: "no-store" });
        const data = await response.json().catch(() => null);
        if (!response.ok || !data?.user) throw new Error("no session");
        if (!active) return;
        setUser(data.user);
        setState("ready");

        // The account stores the plan's short code. Its name comes from the plans list; if that
        // cannot be read, the card simply leaves the name out.
        const slug = data.user.subscriptionPlan;
        if (!slug || slug === "free") return;
        const plans = await fetch(`${API_URL}/payments/plans`, { cache: "no-store" })
          .then(answer => (answer.ok ? answer.json() : []))
          .catch(() => []);
        const match = Array.isArray(plans) ? (plans as Plan[]).find(plan => plan?.slug === slug) : undefined;
        if (active && match?.name) setPlanName(match.name);
      } catch {
        if (active) setState("failed");
      }
    }

    void load();
    return () => { active = false; };
  }, []);

  if (state === "loading") {
    return <p className="text-[13px] leading-6 text-white/55">Loading your plan...</p>;
  }

  if (state === "failed" || !user) {
    return (
      <div>
        <p role="alert" className="text-[13px] leading-6 text-white/70">
          Your plan could not be loaded just now. You can still see it on the Membership page.
        </p>
        <Link href="/membership" className="bn-button mt-4 inline-flex min-h-11 items-center rounded-md border border-[#E28906] px-5 text-[13px] font-semibold text-[#E28906] transition hover:bg-[#E28906] hover:text-[#080808]">
          Open Membership
        </Link>
      </div>
    );
  }

  const status = membershipState(user);
  const until = longDate(user.subscriptionExpiresAt);

  const label = status === "paid" ? "BNB Premium" : status === "grace" ? "Plan ended · 3-day grace" : "Free Access";
  const detail = status === "paid"
    ? `${planName ? `${planName}. ` : ""}${until ? `Your access runs until ${until}.` : "Your plan is active."}`
    : status === "grace"
      ? `${planName ? `${planName} ` : "Your plan "}ended${until ? ` on ${until}` : ""}. For three days you can reread Nuggets you already opened. Renew to open new ones.`
      : "You are on Free Access. A paid plan gives you a monthly allowance of Nuggets to open and keep.";

  return (
    <div>
      <span className="inline-flex items-center gap-2 rounded-sm bg-[#E28906]/15 px-3 py-2 text-[12px] font-semibold uppercase tracking-[0.05em] text-[#E28906]">
        <Crown size={14} aria-hidden="true" />
        {label}
      </span>

      <p className="mt-4 max-w-[640px] text-[14px] leading-6 text-white/70">{detail}</p>

      <div className="mt-5 flex flex-wrap gap-3">
        <Link href="/membership" className="bn-button inline-flex min-h-11 items-center rounded-md border border-[#E28906] bg-[#E28906] px-5 text-[13px] font-semibold text-[#080808] transition hover:bg-[#E28906]">
          {status === "paid" ? "Manage plan" : status === "grace" ? "Renew plan" : "See plans and upgrade"}
        </Link>
        {status !== "free" && (
          <Link href="/membership#auto-renew" className="bn-button inline-flex min-h-11 items-center rounded-md border border-white/20 px-5 text-[13px] font-semibold text-white/80 transition hover:border-white/40">
            Automatic renewal
          </Link>
        )}
      </div>
    </div>
  );
}
