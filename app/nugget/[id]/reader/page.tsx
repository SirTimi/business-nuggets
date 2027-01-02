import ReaderStudyNotes from "@/components/ReaderStudyNotes";
import { nuggetMetadata } from "@/lib/nugget-metadata";
import { displayTopicName } from "@/lib/topic-display";
import FormattedNuggetText from "@/components/FormattedNuggetText";
import Link from "next/link";
import { notFound } from "next/navigation";
import ReaderAudioBar from "@/components/ReaderAudioBar";

import Navbar from "@/components/navbar";
import PremiumNuggetGate from "@/components/PremiumNuggetGate";
import NuggetAccessExpiryGate from "@/components/NuggetAccessExpiryGate";
import NuggetAccessLimitGate from "@/components/NuggetAccessLimitGate";
import ReaderProgressTracker from "@/components/ReaderProgressTracker";

import {
  getNuggetBySlugFromApi,
  hasPremiumNuggetAccess,
  PremiumRequiredError,
  NuggetAccessError,
} from "@/lib/nuggets-api";
import {
  getServerMemberToken,
  getServerVisitorHeaders,
} from "@/lib/server-member-token";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // The same check the page makes, in the same order. A member without Premium is shown
  // the gate and the Nugget is never asked for; asking here would open it and spend one of
  // a free member's selections for a page that shows them nothing.
  try {
    if (!(await hasPremiumNuggetAccess(await getServerMemberToken(), await getServerVisitorHeaders()))) return { title: "Reader" };
  } catch {
    return { title: "Reader" };
  }
  return nuggetMetadata(id);
}

export default async function ReaderViewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const token =
    await getServerMemberToken();

  const visitorHeaders =
    await getServerVisitorHeaders();

  if (!(await hasPremiumNuggetAccess(token, visitorHeaders))) {
    return <PremiumNuggetGate reader guest={!token} backHref={`/nugget/${encodeURIComponent(id)}`} />;
  }

  let nugget = null;

  try {
    nugget =
      await getNuggetBySlugFromApi(
        id,
        token,
        visitorHeaders,
      );
  } catch (error) {
    if (error instanceof PremiumRequiredError) {
      return <PremiumNuggetGate guest={!token} nugget={error.teaser} />;
    }
    if (error instanceof NuggetAccessError) {
      return <NuggetAccessLimitGate message={error.message} code={error.code} nugget={error.teaser} />;
    }

    throw error;
  }

  if (!nugget) {
    notFound();
  }

  return (
    <NuggetAccessExpiryGate expiresAt={nugget.accessExpiresAt} planEndsAt={nugget.planEndsAt} durationHours={nugget.accessDurationHours} restored={nugget.accessRestored} grace={nugget.accessInGrace}>
    <div className="min-h-screen bg-[#F5F0E8] pb-[96px] text-[#15120E]">
      <ReaderProgressTracker nuggetId={nugget.id} />

      <Navbar />

      {/* 1040, not 1180: the reading column stops at 36em (about 80 characters), so a wider
          page only opened a hole between the text and the notes panel. */}
      <main className="mx-auto w-full max-w-[1040px] px-5 py-10 sm:px-8 lg:px-10 lg:py-12">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_270px]">
          <article className="min-w-0">
            <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#79500A]">
              Nugget {nugget.number} · {displayTopicName(nugget.topic)}
            </p>

            <h1 className="bn-hero-title mt-3 max-w-[800px] font-serif text-[40px] leading-[1.05] text-[#15120E]">
              {nugget.title}
            </h1>

            {nugget.scriptureText && (
              <blockquote className="mt-6 max-w-[800px] border-l-2 border-[#E28906] pl-5">
                <FormattedNuggetText className="font-serif whitespace-pre-line break-words text-[18px] italic leading-8 text-[#655D53]" text={`“${nugget.scriptureText}”`} />

                <p className="mt-3 text-[13px] font-semibold uppercase tracking-[0.08em] text-[#79500A]">
                  {nugget.scriptureRef}
                </p>
              </blockquote>
            )}

            <section className="mt-9">
              <h2 className="bn-nugget-section-title font-serif text-[20px] leading-tight text-[#15120E]">
                Key Principles and Boundaries
              </h2>

              <FormattedNuggetText className="bn-prose mt-4 whitespace-pre-line break-words text-[#4F4941]" text={nugget.keyPrinciple ||
                  "Commentary for this Nugget will be added soon."} />
            </section>

            {nugget.marketplaceApplication && (
              <section className="mt-9">
                <h2 className="bn-nugget-section-title font-serif text-[20px] leading-tight text-[#15120E]">
                  Marketplace Application
                </h2>

                <FormattedNuggetText className="bn-prose mt-4 whitespace-pre-line break-words text-[#4F4941]" text={nugget.marketplaceApplication} />
              </section>
            )}

            {nugget.details && (
              <section className="mt-9">
                <h2 className="bn-nugget-section-title font-serif text-[20px] leading-tight text-[#15120E]">Explanation: Full Biblical Context and Teaching</h2>
                <FormattedNuggetText className="bn-prose mt-4 whitespace-pre-line break-words text-[#4F4941]" text={nugget.details} />
              </section>
            )}

            {nugget.practicalActionPlan &&
              nugget.practicalActionPlan.length > 0 && (
                <section className="mt-9">
                  <h2 className="bn-nugget-section-title font-serif text-[20px] leading-tight text-[#15120E]">
                    Practical Action Plan
                  </h2>

                  <ol className="mt-4 space-y-3">
                    {nugget.practicalActionPlan.map(
                      (action, index) => (
                        <li
                          key={`${index}-${action}`}
                          className="bn-prose flex gap-3 whitespace-pre-line break-words text-[#4F4941]"
                        >
                          <span className="shrink-0 font-semibold text-[#79500A]">
                            {index + 1}.
                          </span>

                          <FormattedNuggetText text={action} />
                        </li>
                      ),
                    )}
                  </ol>
                </section>
              )}

            {nugget.challenges?.length > 0 && (
              <section className="mt-9">
                <h2 className="bn-nugget-section-title font-serif text-[20px] leading-tight text-[#15120E]">Challenges &amp; Reflection</h2>
                <ul className="bn-prose mt-4 list-disc space-y-3 pl-5 text-[#4F4941]">
                  {nugget.challenges.map((prompt, index) => <li key={index}><FormattedNuggetText text={prompt} /></li>)}
                </ul>
              </section>
            )}

            <Link
              href={`/nugget/${nugget.slug}`}
              className="mt-10 inline-flex items-center text-[13px] font-semibold text-[#79500A] transition hover:text-[#6F5224]"
            >
              ← Back to Nugget
            </Link>
          </article>

          <aside className="self-start lg:sticky lg:top-24">
            <ReaderStudyNotes key={nugget.id} nuggetId={nugget.id} title={nugget.title} slug={nugget.slug} />
          </aside>
        </div>
      </main>

      <ReaderAudioBar
        key={`${nugget.slug}-${nugget.nuggetAudioUrl || nugget.musicalAudioUrl || nugget.audioUrl || ""}`}
        title={nugget.title}
        subtitle={`${nugget.scriptureRef} · ${displayTopicName(nugget.topic)}`}
        slug={nugget.slug}
        coverImage={nugget.image}
        audioSrc={nugget.nuggetAudioUrl || null}
        musicSrc={nugget.musicalAudioUrl || nugget.audioUrl || null}
      />
    </div>
    </NuggetAccessExpiryGate>
  );
}