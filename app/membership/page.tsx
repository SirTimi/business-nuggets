"use client";

import { displayTopicName } from "@/lib/topic-display";
import Image from "next/image";
import Link from "next/link";

import {
  Crown,
  Library,
  Mail,
} from "lucide-react";

import {
  useEffect,
  useState,
} from "react";

import Navbar from "@/components/navbar";
import Footer from "@/components/Footer";
import PremiumCheckout from "@/components/PremiumCheckout";
import TopUpBundles from "@/components/TopUpBundles";
import AutoRenewStatus from "@/components/AutoRenewStatus";

import { getPublishedNuggets } from "@/lib/nuggets-api";

import type { Nugget } from "@/types/nugget";

type User = {
  id: number;
  name: string;
  email: string;
  role?: string;
  membershipTier?: string;
  subscriptionPlan?: string;
  subscriptionStatus?: string;
  subscriptionExpiresAt?: string | null;
};

export default function MembershipPage() {
  const [user, setUser] =
    useState<User | null>(null);

  const [goldNuggets, setGoldNuggets] =
    useState<Nugget[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  useEffect(() => {
    async function loadMembership() {
      try {
        const response = await fetch("/api/member/auth/session", { cache: "no-store" });
        if (response.status === 401) return;
        const data = await response.json().catch(() => null);
        // A visitor with no session is answered 200 with authenticated: false.
        if (response.ok && data?.authenticated === false) return;
        if (!response.ok || !data?.user) throw new Error("Could not load your membership details. You can still view the available plans below.");
        setUser(data.user);
        const nuggets = await getPublishedNuggets(localStorage.getItem("token"), undefined, { gold: true }).catch(() => []);
        setGoldNuggets(
          nuggets
            .filter(
              (nugget) =>
                nugget.isGold,
            )
            .slice(0, 3),
        );
      } catch {
        setError(
          "Could not load membership details. Please refresh to retry.",
        );
      } finally {
        setLoading(false);
      }
    }

    void loadMembership();
  }, []);

  const expiry = Date.parse(user?.subscriptionExpiresAt || "");
  const hasPaidPlan = user?.membershipTier?.toLowerCase() === "premium" &&
    user?.subscriptionPlan !== "free" &&
    user?.subscriptionStatus !== "cancelled" &&
    user?.subscriptionStatus !== "revoked";
  const isPremium = Boolean(hasPaidPlan && Number.isFinite(expiry) &&
    Date.now() < expiry + 72 * 60 * 60 * 1000);
  const inGrace = isPremium && Date.now() >= expiry;

  return (
    <>
      <div className="flex min-h-screen flex-col bn-cream-page bg-[#F5F0E8] text-[#211E19]">
        <Navbar />

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-5 py-10 sm:px-8 lg:px-10 lg:py-12">
          <Link
            href={user ? "/workspace" : "/library"}
            className="text-[12px] font-medium text-[#E28906] transition hover:text-[#E28906]"
          >
            {user ? "← My Wisdom Workspace" : "← Library"}
          </Link>

          <section className="mt-4">
            <h1 className="bn-hero-title font-serif text-[44px] leading-tight">
              {user ? "Your BNB Premium Membership" : "Premium Membership"}
            </h1>

            <p className="mt-4 max-w-[760px] text-[16px] leading-7 text-white/55">
              {user
                ? "Manage your current access, choose a Premium plan and complete payment securely with Paystack."
                : "Compare the plans below. To subscribe, create a free account or log in, then pay securely with Paystack."}
            </p>
          </section>

          {!loading && !error && !user && (
            <section data-guest-membership className="mt-8 rounded-[12px] border border-[#E28906]/55 bg-[#111111] p-5 sm:p-6">
              <h2 className="font-serif text-[24px] text-[#FAF9F6]">
                New to Business Nuggets?
              </h2>

              <p className="mt-3 max-w-[760px] text-[15px] leading-7 text-white/55">
                A free account lets you open Nuggets every month at no cost. You can move to Premium from your account at any time.
              </p>

              <div className="mt-5 flex flex-wrap gap-3">
                <Link
                  href="/register?next=%2Fmembership"
                  className="bn-button inline-flex min-h-11 items-center justify-center rounded-md bg-[#E28906] px-5 text-[14px] font-semibold text-[#080808] transition hover:bg-[#E28906]"
                >
                  Create free account
                </Link>

                <Link
                  href="/login?next=%2Fmembership"
                  className="bn-button inline-flex min-h-11 items-center justify-center rounded-md border border-white/15 px-5 text-[14px] font-medium text-white/75 transition hover:border-[#E28906]/40 hover:text-[#E28906]"
                >
                  Log in
                </Link>
              </div>
            </section>
          )}

          {error && (
            <div className="mt-7 rounded-md border border-red-500/20 bg-red-500/[0.05] px-4 py-3">
              <p className="text-[15px] leading-6 text-red-300">
                {error}
              </p>
            </div>
          )}

          {!loading &&
            !error && user && (
              <section className="mt-8 rounded-[12px] border border-[#E28906]/55 bg-[#111111] p-5 sm:p-6">
                <h2 className="font-serif text-[28px]">
                  {user?.name ||
                    "BNB Member"}
                </h2>

                <div className="mt-4">
                  <span className="inline-flex items-center gap-2 rounded-sm bg-[#E28906]/15 px-3 py-2 text-[12px] font-semibold uppercase tracking-[0.05em] text-[#E28906]">
                    <Crown size={14} />
                    {inGrace ? "Paid Reading • 3-day Grace Period" : isPremium
                      ? "BNB Premium • Current Membership"
                      : "Free Access • Current Membership"}
                  </span>
                </div>

                <p className="mt-5 max-w-[850px] text-[16px] leading-7 text-white/55">
                  {inGrace
                    ? "Your plan has expired. For three days you can reread Nuggets you already opened. Renew your paid plan to resume new monthly selections and spend Top-up credits."
                    : isPremium
                    ? "Your paid subscription includes a monthly Nugget selection allowance. Every Nugget you have opened stays available for as long as your paid plan is active."
                    : "Your account currently has Free Access. Upgrade to unlock paid Nugget selections and Top-up bundles."}
                </p>

                {isPremium && (
                  <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-[14px] text-white/45">
                    <span>
                      Plan: {user?.subscriptionPlan || "Premium"}
                    </span>
                    <span>
                      Status: {user?.subscriptionStatus || "active"}
                    </span>
                    {user?.subscriptionExpiresAt && (
                      <span>
                        Access until: {new Date(
                          user.subscriptionExpiresAt,
                        ).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                )}

                {(isPremium || inGrace) && <AutoRenewStatus />}

                <div className="mt-6 flex flex-wrap gap-3">
                  <Link
                    href="/library/account"
                    className="bn-button inline-flex min-h-11 items-center justify-center rounded-md border border-white/10 bg-[#080808] px-4 text-[14px] font-medium text-white/75 transition hover:border-[#E28906]/35 hover:text-white"
                  >
                    Billing &amp; Membership Help →
                  </Link>

                  <Link
                    href="/contact"
                    className="bn-button inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-[#E28906] px-4 text-[14px] font-semibold text-[#080808] transition hover:bg-[#E28906]"
                  >
                    <Mail size={15} />
                    Contact Support →
                  </Link>
                </div>
              </section>
            )}

          {!loading && (
            <PremiumCheckout
              isPremium={Boolean(
                isPremium,
              )}
              currentPlan={
                user?.subscriptionPlan
              }
            />
          )}

          <TopUpBundles />

          {user && !isPremium && (
            <section className="mt-12">
              <h2 className="font-serif text-[32px] leading-tight">
                Premium Teachings
              </h2>

              <p className="mt-3 text-[16px] leading-7 text-white/50">
                Gold Nuggets are reserved for Premium members.
              </p>

              {loading && (
                <div className="mt-6 space-y-4">
                  {[1, 2].map((item) => (
                    <div
                      key={item}
                      className="h-[88px] animate-pulse rounded-[10px] border border-white/10 bg-[#111111]"
                    />
                  ))}
                </div>
              )}

              {!loading &&
                goldNuggets.length === 0 && (
                  <div className="mt-6 rounded-[10px] border border-white/10 bg-[#111111] p-6">
                    <p className="text-[16px] leading-7 text-white/50">
                      No published Gold teachings are available yet.
                    </p>
                  </div>
                )}

              {!loading &&
                goldNuggets.length > 0 && (
                  <div className="mt-6 space-y-4">
                    {goldNuggets.map((nugget) => (
                      <Link
                        key={nugget.id}
                        href={`/nugget/${nugget.slug}`}
                        className="group flex items-center gap-4 rounded-[10px] border border-white/10 bg-[#111111] p-4 transition hover:border-[#E28906]/40"
                      >
                        <div className="relative h-[64px] w-[80px] shrink-0 overflow-hidden rounded-md bg-[#181818]">
                          <Image
                            src={nugget.image}
                            alt={nugget.title}
                            fill
                            sizes="80px"
                            className="object-cover"
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-serif text-[22px] leading-6 text-white/90 transition group-hover:text-[#E28906]">
                              {nugget.title}
                            </h3>

                            <span className="rounded-sm bg-[#E28906]/15 px-2 py-1 text-[12px] font-semibold uppercase tracking-[0.05em] text-[#E28906]">
                              Gold
                            </span>
                          </div>

                          <p className="mt-1 text-[14px] text-white/40">
                            {nugget.scriptureRef}
                            {nugget.topic &&
                              ` • ${displayTopicName(nugget.topic)}`}
                            {nugget.duration &&
                              ` • ${nugget.duration}`}
                          </p>
                        </div>

                        <span className="hidden shrink-0 text-[14px] font-medium text-[#E28906] sm:block">
                          Unlock →
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
            </section>
          )}

          <section className="mt-10 rounded-[10px] border border-[#E28906]/20 bg-[#E28906]/[0.14] px-5 py-4">
            <p className="text-[15px] font-semibold text-[#E28906]">
              Membership questions?
            </p>

            <p className="mt-2 text-[16px] leading-7 text-white/50">
              Payments are processed securely by Paystack. Premium access starts as soon as your payment is confirmed.
            </p>
          </section>
        </main>

        <Footer />
      </div>
    </>
  );
}
