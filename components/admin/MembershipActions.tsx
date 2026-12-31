"use client";

import { useState } from "react";
import { API_URL } from "@/lib/api";

/*
 * Admin actions on memberships, on the Subscriptions → Payments tab:
 *
 *  - Grant a paid plan for a number of months without a payment (a
 *    complimentary membership). It is recorded on the list as an entry of 0.
 *  - Mark a payment refunded, or revoke a grant. Either takes back what the
 *    entry gave; the entry stays on the list.
 *
 * Every action asks for a reason, because the reason is what the next admin
 * reads when they wonder why a member has, or lost, access.
 */

type Plan = { slug: string; name: string; billingCycle: string; priceCents: number };

const token = () => localStorage.getItem("adminToken") || sessionStorage.getItem("adminToken");

async function post(path: string, body: unknown) {
  const response = await fetch(API_URL + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token() },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = Array.isArray(data?.message) ? data.message.join(", ") : data?.message;
    throw new Error(message || "The server refused this. Please try again.");
  }
  return data;
}

const field = "mt-1 h-10 w-full rounded-md border border-white/15 bg-[#080808] px-3 text-sm text-white outline-none focus:border-[#E28906]";

export function GrantMembershipForm({ plans, onDone }: { plans: Plan[]; onDone: () => void }) {
  const paidPlans = plans.filter((plan) => plan.billingCycle !== "free" && plan.priceCents > 0);
  const [email, setEmail] = useState("");
  const [planSlug, setPlanSlug] = useState("");
  const [months, setMonths] = useState("1");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const chosenPlan = planSlug || paidPlans[0]?.slug || "";
  const monthCount = Number(months);
  const ready = email.trim() && chosenPlan && Number.isInteger(monthCount) && monthCount >= 1 && monthCount <= 36 && note.trim();

  async function submit() {
    if (!ready || saving) return;
    setSaving(true);
    setError("");
    setDone("");
    try {
      const result = await post("/admin/subscriptions/grants", { email: email.trim(), planSlug: chosenPlan, months: monthCount, note: note.trim() });
      const until = result?.membership?.subscriptionExpiresAt ? new Date(result.membership.subscriptionExpiresAt).toLocaleDateString() : "";
      setDone(`Granted. ${email.trim()} now has paid access${until ? ` until ${until}` : ""}.`);
      setEmail("");
      setNote("");
      onDone();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not grant the membership.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mt-5 rounded-[10px] border border-white/10 bg-[#111111] p-5">
      <h2 className="font-serif text-[18px]">Grant complimentary membership</h2>
      <p className="mt-1 max-w-2xl text-xs leading-5 text-white/45">
        Gives a member a paid plan for a number of months with no payment. It appears below as an entry of 0 and
        behaves like a payment: it adds to any time the member already has, and it can be revoked.
      </p>

      {paidPlans.length === 0 ? (
        <p className="mt-4 text-sm text-white/50">Create a paid plan first; there is nothing to grant yet.</p>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm text-white/70">Member&apos;s email
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} className={field} autoComplete="off" />
          </label>
          <label className="text-sm text-white/70">Plan
            <select value={chosenPlan} onChange={(event) => setPlanSlug(event.target.value)} className={field}>
              {paidPlans.map((plan) => <option key={plan.slug} value={plan.slug}>{plan.name}</option>)}
            </select>
          </label>
          <label className="text-sm text-white/70">Months (1 to 36)
            <input type="number" min={1} max={36} value={months} onChange={(event) => setMonths(event.target.value)} className={field} />
          </label>
          <label className="text-sm text-white/70">Reason
            <input value={note} maxLength={300} onChange={(event) => setNote(event.target.value)} className={field} placeholder="Why this member gets it" />
          </label>
        </div>
      )}

      {error && <p role="alert" className="mt-3 text-sm text-red-400">{error}</p>}
      {done && <p role="status" className="mt-3 text-sm text-emerald-400">{done}</p>}

      {paidPlans.length > 0 && (
        <button type="button" onClick={() => void submit()} disabled={!ready || saving}
          className="mt-4 rounded-md bg-[#E28906] px-4 py-2 text-sm font-semibold text-black disabled:cursor-not-allowed disabled:opacity-50">
          {saving ? "Granting..." : "Grant membership"}
        </button>
      )}
    </section>
  );
}

/** The action offered on one row of the payments list, if any. */
export function EntryAction({ entry, onDone }: { entry: { id: number; status: string; provider?: string | null }; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (entry.status.toLowerCase() !== "paid") return null;

  const isGrant = entry.provider === "grant";
  const action = isGrant ? "revoke" : "refund";
  const label = isGrant ? "Revoke" : "Mark refunded";

  async function confirm() {
    if (!note.trim() || saving) return;
    setSaving(true);
    setError("");
    try {
      await post(`/admin/subscriptions/transactions/${entry.id}/${action}`, { note: note.trim() });
      setOpen(false);
      setNote("");
      onDone();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not update this entry.");
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-[8px] text-white/45 underline underline-offset-2 hover:text-white">
        {label}
      </button>
    );
  }

  return (
    <div className="min-w-[220px]">
      <p className="text-[8px] leading-4 text-white/55">
        {isGrant
          ? "Takes this grant back. The member loses the time it gave."
          : "Use after the money has gone back to the member. They lose what this payment gave; no money is moved by this button."}
      </p>
      <input value={note} maxLength={300} onChange={(event) => setNote(event.target.value)} placeholder="Reason"
        className="mt-2 h-8 w-full rounded-md border border-white/15 bg-[#080808] px-2 text-[10px] text-white outline-none focus:border-[#E28906]" />
      {error && <p role="alert" className="mt-1 text-[8px] text-red-400">{error}</p>}
      <div className="mt-2 flex gap-3">
        <button type="button" onClick={() => void confirm()} disabled={!note.trim() || saving} className="text-[8px] font-semibold text-red-400 disabled:opacity-50">
          {saving ? "Saving..." : label}
        </button>
        <button type="button" onClick={() => { setOpen(false); setError(""); }} disabled={saving} className="text-[8px] text-white/45">Cancel</button>
      </div>
    </div>
  );
}
