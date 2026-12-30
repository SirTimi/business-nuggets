import Link from "next/link";
import type { NuggetGateTeaser } from "@/types/nugget";

export default function NuggetAccessLimitGate({
  message,
  code,
  nugget,
}: {
  message: string;
  code?: string;
  nugget?: NuggetGateTeaser;
}) {
  const inGrace = code === "SUBSCRIPTION_GRACE";
  const outOfCredits = code === "TOPUP_CREDITS_EXHAUSTED";
  return (
    <main className="flex min-h-screen items-center justify-center bn-cream-page bg-[#F5F0E8] px-5 py-20 text-center text-[#211E19]">
      <section className="max-w-[560px] rounded-2xl border border-[#E28906]/35 bg-[#111111] p-8 sm:p-10">
        <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#E28906]">{inGrace ? "Subscription grace" : "Nugget access limit"}</p>
        <h1 className="mt-4 font-serif text-[32px]">{inGrace ? "Your paid reading grace period" : outOfCredits ? "Top-up credits are used" : "Your current selection is full"}</h1>
        {nugget && (
          <p className="mt-4 font-serif text-[18px] leading-snug text-[#FAF9F6]">
            {nugget.title}
            {nugget.scriptureRef && <span className="mt-1 block text-[13px] italic text-white/55">{nugget.scriptureRef}</span>}
          </p>
        )}
        <p className="mt-4 text-[14px] leading-7 text-white/55">{message}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/library" className="bn-button inline-flex rounded-lg border border-white/20 px-6 py-3 text-[13px] font-semibold text-white">Return to Library</Link>
          <Link href="/membership" className="bn-button inline-flex rounded-lg bg-[#E28906] px-6 py-3 text-[13px] font-semibold text-[#080808]">{inGrace ? "Renew Subscription" : "Get More Nuggets"}</Link>
        </div>
      </section>
    </main>
  );
}
