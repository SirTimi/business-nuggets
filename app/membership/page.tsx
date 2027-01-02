"use client";

import { displayTopicName } from "@/lib/topic-display";
import Image from "next/image";
import Link from "next/link";

import {
  Crown,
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
import help from "@/components/help.module.css";
import styles from "./membership.module.css";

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
      {/* bn-cream-page recolours the older white-on-dark text classes still used by the Premium Teachings list below. */}
      <div className={`flex min-h-screen flex-col bn-cream-page bg-[#F5F0E8] ${help.page}`}>
        <Navbar />

        <main className="flex-1">
          <header className={help.hero}>
            <div className={`${help.wrap} ${help.heroInner}`}>
              <p className={help.eyebrow}>Membership</p>
              <h1>{user ? "Your Membership" : "Premium Membership"}</h1>
              <p className={help.lead}>
                {user
                  ? "Manage your plan, renew it or move to another, and pay securely with Paystack."
                  : "Start free or choose a plan that fits your reading pace."}
              </p>
            </div>
          </header>

          <div className={`${help.wrap} ${styles.body}`}>
          {!loading && !error && !user && (
            <section data-guest-membership className={styles.welcome}>
              <div>
                <h2>New to Business Nuggets?</h2>
                <p>Read for free each month and upgrade anytime.</p>
              </div>
              <div className={styles.welcomeActions}>
                <Link href="/register?next=%2Fmembership" className={help.button}>Create free account</Link>
                <Link href="/login?next=%2Fmembership" className={styles.textLink}>Log in</Link>
              </div>
            </section>
          )}

          {error && <div role="alert" className={styles.alert}>{error}</div>}

          {!loading &&
            !error && user && (
              <section className={styles.member}>
                <h2>{user?.name || "Member"}</h2>

                <span className={styles.status}>
                  <Crown size={16} aria-hidden="true" />
                  {inGrace ? "Paid Reading • 3-day Grace Period" : isPremium
                    ? "Paid Plan • Current Membership"
                    : "Free Access • Current Membership"}
                </span>

                <p>
                  {inGrace
                    ? "Your plan has expired. For three days you can reread Nuggets you already opened. Renew your paid plan to resume new monthly selections and spend Top-up credits."
                    : isPremium
                    ? "Your paid subscription includes a monthly Nugget selection allowance. Every Nugget you have opened stays available for as long as your paid plan is active."
                    : "Your account currently has Free Access. Upgrade to unlock paid Nugget selections and Top-up bundles."}
                </p>

                {isPremium && (
                  <div className={styles.facts}>
                    <span>Plan: {user?.subscriptionPlan || "Premium"}</span>
                    <span>Status: {user?.subscriptionStatus || "active"}</span>
                    {user?.subscriptionExpiresAt && (
                      <span>Access until: {new Date(user.subscriptionExpiresAt).toLocaleDateString()}</span>
                    )}
                  </div>
                )}

                {(isPremium || inGrace) && <div className="bn-dark-surface"><AutoRenewStatus /></div>}

                <div className={styles.memberActions}>
                  <Link href="/contact" className={help.button}><Mail size={22} aria-hidden="true" />Contact support</Link>
                  <Link href="/library/account" className={styles.textLink}>Billing &amp; membership help</Link>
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

                            <span className="rounded-sm bg-[#E28906]/15 px-2 py-1 text-[13px] font-semibold uppercase tracking-[0.05em] text-[#E28906]">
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

          <section className={`${help.cta} ${styles.questions}`}>
            <h2>Membership questions?</h2>
            <Link href="/faqs" className={help.button}>View FAQs</Link>
          </section>
          </div>
        </main>

        <Footer />
      </div>
    </>
  );
}
