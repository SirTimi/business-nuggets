"use client";

import { useEffect, useState } from "react";
import { API_URL } from "@/lib/api";
import { loginFor } from "@/lib/auth-return";
import styles from "@/app/membership/membership.module.css";

type Bundle = { slug: string; name: string; credits: number; priceCents: number; currency: string; active: boolean };
type Wallet = {
  balance: number; lifetimePurchased: number; lifetimeUsed: number; expired: number; invalidated: number; nextExpiryAt: string | null;
  canSpend: boolean; inGrace: boolean; graceEndsAt: string | null;
  lots: { reference: string; remainingCredits: number; originalExpiresAt: string }[];
};
type Allowance = { maxNuggets: number | null; used: number; remaining: number | null; expiresAt?: string | null };

function formatMoney(cents: number, currency: string) {
  try { return new Intl.NumberFormat("en-NG", { style:"currency", currency }).format(cents / 100); }
  catch { return currency + " " + (cents / 100).toFixed(2); }
}

export default function TopUpBundles() {
  const [bundles, setBundles] = useState<Bundle[]>([]);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [allowance, setAllowance] = useState<Allowance | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [paying, setPaying] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const token = localStorage.getItem("token");
        const response = await fetch(API_URL + "/topups/bundles", { cache: "no-store" });
        const catalog = await response.json().catch(() => []);
        if (!response.ok) throw new Error(catalog?.message || "Could not load Top-up bundles.");
        if (!mounted) return;
        setBundles(Array.isArray(catalog) ? catalog : []);
        if (token) {
          const headers = { Authorization: "Bearer " + token };
          const [balanceResponse, nuggetResponse] = await Promise.all([
            fetch(API_URL + "/topups/wallet", { headers, cache:"no-store" }),
            fetch(API_URL + "/nuggets?limit=1", { headers, cache:"no-store" }),
          ]);
          if (balanceResponse.ok) setWallet(await balanceResponse.json());
          if (nuggetResponse.ok) {
            const nuggets = await nuggetResponse.json();
            if (mounted && nuggets?.access) setAllowance(nuggets.access);
          }
        }
      } catch (cause) {
        if (mounted) setError(cause instanceof Error ? cause.message : "Could not load Top-ups.");
      } finally { if (mounted) setLoading(false); }
    }
    void load();
    return () => { mounted = false; };
  }, []);

  async function buy(slug: string) {
    const token = localStorage.getItem("token");
    if (!token) {
      window.location.assign(loginFor("/membership#topups"));
      return;
    }
    if (!wallet?.canSpend) { setError("Renew or activate a paid subscription before buying Top-ups."); return; }
    setPaying(slug); setError("");
    try {
      const response = await fetch(API_URL + "/payments/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ planSlug: "topup:" + slug }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.authorizationUrl) {
        const message = data.message;
        throw new Error(Array.isArray(message) ? message.join("; ") : message || "Could not begin the Top-up payment.");
      }
      window.location.assign(data.authorizationUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not begin the Top-up payment.");
      setPaying(null);
    }
  }

  return (
    <section id="topups" className={styles.topups}>
      <div className={styles.topupsHead}>
        <h2>Nugget Top-up Bundles</h2>
        {!loading && bundles.length === 0 && <span>Currently unavailable</span>}
        {loading && <span>Loading bundles…</span>}
      </div>
      <p>
        Extra credits expire after 3 months and carry over when you renew or upgrade. You need an active paid plan to use them.
      </p>
      {error && <p role="alert" className={styles.alert}>{error}</p>}

      {/* The balance, the allowance bar and the bundles keep their dark surface; it only appears when there is one of them to show. */}
      {(wallet || bundles.length > 0 || (allowance && typeof allowance.maxNuggets === "number")) && (
      <div className={`bn-dark-surface bg-[#111111] text-[#FAF9F6] ${styles.topupsBody}`}>
      {wallet && (
          <div className="mb-5 w-fit rounded-lg border border-[#E28906]/30 bg-[#E28906]/5 px-5 py-3 text-center">
            <p className="text-[13px] text-white/55">Unused Top-up Credits</p>
            <p className="mt-1 font-serif text-3xl text-[#E28906]">{wallet.balance}</p>
            <p className="text-[13px] text-white/40">Valid for 3 months from purchase</p>
            {wallet.nextExpiryAt && <p className="mt-1 text-[13px] text-white/45">Next expiry: {new Date(wallet.nextExpiryAt).toLocaleDateString()}</p>}
            {wallet.expired > 0 && <p className="mt-1 text-[13px] text-white/40">{wallet.expired} unused credits expired</p>}
            {wallet.invalidated > 0 && <p className="mt-1 text-[13px] text-white/40">{wallet.invalidated} unused credits withdrawn</p>}
          </div>
      )}

      {allowance && typeof allowance.maxNuggets === "number" && (
        <div className="rounded-lg border border-white/10 p-4">
          <div className="flex flex-wrap justify-between gap-3 text-sm text-white/75">
            <span>Monthly Nuggets</span><span>{allowance.used} / {allowance.maxNuggets} used</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-[#E28906]"
              style={{width: Math.min(100, Math.round(100 * allowance.used / Math.max(1, allowance.maxNuggets))) + "%"}} />
          </div>
          <p className="mt-2 text-[13px] text-white/45">
            Remaining monthly selections: {allowance.remaining ?? "—"}
            {allowance.expiresAt ? " · Resets " + new Date(allowance.expiresAt).toLocaleDateString() : ""}
          </p>
        </div>
      )}

      {wallet?.inGrace && (
        <p role="status" className="mt-4 rounded-md border border-[#E28906]/30 p-3 text-sm text-[#E28906]">
          Your subscription is in its three-day grace period. Nuggets you have already opened remain readable.
          Renew to open new ones; your unused Top-up credits are kept and can be spent again once you renew.
        </p>
      )}

      <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {bundles.map(bundle => (
          <article key={bundle.slug} className="rounded-lg border border-white/10 bg-[#080808] p-5">
            <h3 className="font-serif text-xl text-white">{bundle.name}</h3>
            <p className="mt-4 font-serif text-4xl text-[#E28906]">+{bundle.credits}</p>
            <p className="mt-1 text-sm text-white/50">Extra Nugget selections</p>
            <p className="mt-3 whitespace-nowrap text-[clamp(18px,2.5vw,24px)] tabular-nums text-white">{formatMoney(bundle.priceCents, bundle.currency)}</p>
            <p className="mt-2 text-[13px] leading-5 text-white/45">
              Credits expire 3 months after purchase.
            </p>
            <button type="button" onClick={() => void buy(bundle.slug)}
              disabled={Boolean(paying) || (wallet !== null && !wallet.canSpend)}
              className="mt-5 min-h-11 w-full rounded-md bg-[#E28906] px-4 text-sm font-semibold text-black disabled:cursor-not-allowed disabled:opacity-40">
              {paying === bundle.slug ? "Opening Paystack…" : wallet && !wallet.canSpend ? "Paid plan required" : "Buy Top-up"}
            </button>
          </article>
        ))}
      </div>
      </div>
      )}
    </section>
  );
}
