"use client";

import { useEffect, useState } from "react";
import { API_URL } from "@/lib/api";

/*
 * Automatic renewal on the membership page: whether it is on, which card
 * will be charged, how much and when, and a way to turn it off.
 *
 * It can only be turned on at checkout (the "Renew automatically" tick),
 * because turning it on needs a fresh card payment. Turning it off erases
 * the saved card.
 */

type AutoRenew =
  | { enabled: false }
  | { enabled: true; planName: string; cardLabel: string; amountCents: number; currency: string; chargeOn: string | null; renewsOn: string | null };

function money(cents: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-NG", { style: "currency", currency, minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(cents / 100);
  } catch {
    return `${currency} ${(cents / 100).toFixed(2)}`;
  }
}

const day = (value: string | null) =>
  value ? new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";

export default function AutoRenewStatus() {
  const [state, setState] = useState<AutoRenew | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem("token");
    if (!token) return;

    fetch(`${API_URL}/payments/auto-renew`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" })
      .then(async (response) => (response.ok ? response.json() : null))
      .then((data) => { if (active && data && typeof data.enabled === "boolean") setState(data as AutoRenew); })
      .catch(() => undefined);

    return () => { active = false; };
  }, []);

  async function turnOff() {
    const token = localStorage.getItem("token");
    if (!token || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/payments/auto-renew/cancel`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error("refused");
      setState({ enabled: false });
      setConfirming(false);
      setMessage("Automatic renewal is off and your saved card has been removed. Your plan stays active until it ends.");
    } catch {
      setMessage("Could not turn automatic renewal off. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  // Nothing is shown until the answer is in, so the block never flashes the wrong state.
  if (!state) return null;

  return (
    <div id="auto-renew" className="mt-6 scroll-mt-24 rounded-md border border-white/10 bg-[#080808] p-4">
      <p className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#E28906]">Automatic renewal</p>

      {state.enabled ? (
        <>
          <p className="mt-2 max-w-[760px] text-[15px] leading-6 text-white/65">
            On. {state.cardLabel} will be charged {money(state.amountCents, state.currency)}
            {state.chargeOn ? ` on ${day(state.chargeOn)}` : ""} for another period of {state.planName}. We email you 7 days before.
          </p>

          {confirming ? (
            <div className="mt-3 flex flex-wrap items-center gap-3 text-[14px]">
              <span className="text-white/60">Turn automatic renewal off and remove this card?</span>
              <button type="button" onClick={() => void turnOff()} disabled={busy} className="bn-button rounded-md border border-red-400/40 px-3 py-1.5 font-semibold text-red-300 disabled:opacity-50">
                {busy ? "Turning off..." : "Yes, turn it off"}
              </button>
              <button type="button" onClick={() => setConfirming(false)} disabled={busy} className="bn-button text-white/55 underline underline-offset-2">Keep it on</button>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirming(true)} className="bn-button mt-3 rounded-md border border-white/15 px-3 py-1.5 text-[14px] text-white/75 hover:border-white/30">
              Turn off
            </button>
          )}
        </>
      ) : (
        <p className="mt-2 max-w-[760px] text-[15px] leading-6 text-white/55">
          Off. Your plan ends on its end date unless you renew. To turn it on, tick &ldquo;Renew automatically&rdquo; the next time you pay by card.
        </p>
      )}

      {message && <p role="status" className="mt-3 text-[14px] leading-6 text-white/70">{message}</p>}
    </div>
  );
}
