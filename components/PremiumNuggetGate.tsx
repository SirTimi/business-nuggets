import Link from "next/link";
import { Suspense } from "react";
import Navbar from "@/components/navbar";
import Footer from "@/components/Footer";
import GatePlanPrices from "@/components/GatePlanPrices";
import { displayTopicName } from "@/lib/topic-display";
import type { NuggetGateTeaser } from "@/types/nugget";

/*
 * The page a visitor sees instead of a Nugget they may not open.
 *
 * It always says which Nugget it is (title, scripture reference, a short
 * teaser) when the API supplied that, what the next step is, and what access
 * costs. There are two next steps and each has one label and one route:
 *   - "Create free account" -> /register, returning to the Nugget
 *   - "See Premium plans"   -> /membership
 */
export default function PremiumNuggetGate({
  reader = false,
  previewLimit = false,
  guest = false,
  backHref = "/library",
  accountFor,
  nugget,
}: {
  reader?: boolean;
  previewLimit?: boolean;
  guest?: boolean;
  backHref?: string;
  accountFor?: string;
  nugget?: NuggetGateTeaser;
} = {}) {
  // A guest opened a Nugget outside the public previews: a free account is enough.
  const needsAccount = Boolean(accountFor);
  const returnTo = encodeURIComponent(accountFor || (nugget ? `/nugget/${nugget.slug}` : backHref));

  const badge = needsAccount ? "Free account" : reader || previewLimit ? "Premium membership" : "Premium · Gold";

  const heading = needsAccount
    ? "Create a free account to open this Nugget"
    : reader
      ? "The full teaching is for Premium members"
      : previewLimit
        ? "Open more Nuggets with Premium"
        : "This Nugget is for Premium members";

  const message = needsAccount
    ? "Guests can read the latest preview Nuggets. A free account lets you open more Nuggets every month, and Premium adds Gold Nuggets and the full teaching."
    : reader
      ? "You have read the preview. Premium members continue into the full teaching, with its biblical context and practical action plan."
      : previewLimit
        ? "Premium gives you a larger monthly selection, Gold Nuggets and the full teaching."
        : "Gold Nuggets are part of Premium membership, together with the full teaching and a larger monthly selection.";

  const topic = nugget ? displayTopicName(nugget.topic || nugget.tag) : "";

  return (
    <div className="flex min-h-screen flex-col bn-cream-page bg-[#F5F0E8] text-[#211E19]">
      <Navbar />

      <main className="flex flex-1 items-center justify-center px-5 py-12 sm:px-8 lg:px-10">
        <section className="w-full max-w-[620px] rounded-2xl border border-[#E28906]/35 bg-[#111111] p-6 text-center sm:p-9">
          <span className="inline-flex rounded-full border border-[#E28906]/50 bg-[#E28906]/10 px-3 py-1.5 text-[12px] font-semibold uppercase tracking-[0.12em] text-[#E28906]">
            {badge}
          </span>

          {nugget ? (
            <>
              {topic && (
                <p className="mt-6 text-[12px] font-semibold uppercase tracking-[0.08em] text-[#E28906]">
                  {topic}
                </p>
              )}

              <h1 className="bn-hero-title mt-3 font-serif text-[30px] leading-tight text-[#FAF9F6] sm:text-[36px]">
                {nugget.title}
              </h1>

              {nugget.scriptureRef && (
                <p className="mt-3 text-[14px] italic text-white/55">
                  {nugget.scriptureRef}
                </p>
              )}

              {nugget.teaser && (
                <p className="mx-auto mt-5 max-w-[500px] text-[15px] leading-7 text-white/70">
                  {nugget.teaser}
                </p>
              )}

              <div className="mx-auto mt-7 h-px w-16 bg-[#E28906]/40" />

              {/* Not a heading element: the site's global heading styles would size it above the Nugget title. */}
              <p role="heading" aria-level={2} className="mt-7 font-serif text-[21px] leading-snug text-[#FAF9F6]">
                {heading}
              </p>
            </>
          ) : (
            <h1 className="bn-hero-title mt-5 font-serif text-[34px] leading-tight text-[#FAF9F6] sm:text-[40px]">
              {heading}
            </h1>
          )}

          <p className="mx-auto mt-4 max-w-[500px] text-[15px] leading-7 text-white/55">
            {message}
          </p>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
            {needsAccount ? (
              <>
                <Link
                  href={`/register?next=${returnTo}`}
                  className="bn-button inline-flex min-h-12 items-center justify-center rounded-lg bg-[#E28906] px-6 text-[15px] font-semibold text-[#080808] transition hover:bg-[#E28906]"
                >
                  Create free account
                </Link>

                <Link
                  href={`/login?next=${returnTo}`}
                  className="bn-button inline-flex min-h-12 items-center justify-center rounded-lg border border-white/12 px-6 text-[14px] font-medium text-white/65 transition hover:border-[#E28906]/40 hover:text-[#E28906]"
                >
                  Log in
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/membership"
                  className="bn-button inline-flex min-h-12 items-center justify-center rounded-lg bg-[#E28906] px-6 text-[15px] font-semibold text-[#080808] transition hover:bg-[#E28906]"
                >
                  See Premium plans
                </Link>

                {guest ? (
                  <Link
                    href={`/login?next=${returnTo}`}
                    className="bn-button inline-flex min-h-12 items-center justify-center rounded-lg border border-white/12 px-6 text-[14px] font-medium text-white/65 transition hover:border-[#E28906]/40 hover:text-[#E28906]"
                  >
                    Log in
                  </Link>
                ) : (
                  <Link
                    href={backHref}
                    className="bn-button inline-flex min-h-12 items-center justify-center rounded-lg border border-white/12 px-6 text-[14px] font-medium text-white/65 transition hover:border-[#E28906]/40 hover:text-[#E28906]"
                  >
                    {reader ? "Back to Nugget preview" : "Return to Library"}
                  </Link>
                )}
              </>
            )}
          </div>

          <Suspense fallback={null}>
            <GatePlanPrices />
          </Suspense>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[13px] font-medium text-white/55">
            {needsAccount && (
              <Link href="/membership" className="transition hover:text-[#E28906]">
                See Premium plans
              </Link>
            )}

            {(needsAccount || guest) && (
              <Link href={backHref} className="transition hover:text-[#E28906]">
                {reader ? "Back to Nugget preview" : "Return to Library"}
              </Link>
            )}
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
