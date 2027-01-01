import { displayTopicName } from "@/lib/topic-display";
import { nuggetCardLabel, nuggetHasAudio } from "@/lib/nugget-card";
import cardStyles from "@/app/topic-cards.module.css";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  Clock3,
} from "lucide-react";

import Navbar from "@/components/navbar";
import Footer from "@/components/Footer";
import FollowChallengeButton from "@/components/FollowChallengeButton";

import { getChallengeBySlug, getChallengePage, getPublishedNuggets } from "@/lib/nuggets-api";
import { getServerMemberToken, getServerVisitorHeaders } from "@/lib/server-member-token";
import { slugify } from "@/lib/nuggets";

import type { Nugget } from "@/types/nugget";
import CardPager from "@/components/CardPager";
import { cardPage } from "@/lib/card-pages";
import { pageMetadata } from "@/lib/page-metadata";

const challengeCopy: Record<
  string,
  { description: string }
> = {
  "Starting a Business": {
    description:
      "Build on a strong foundation with biblical wisdom for planning, stewardship, launch and sustainable growth.",
  },
  "Money & Cashflow Problems": {
    description:
      "In times of market instability or cash access constraints, Scripture commands strategic prudence, debt management and structural agility. Explore curated biblical blueprints for navigating capital struggles.",
  },
  "Managing Difficult People": {
    description:
      "Explore biblical principles for accountability, communication, boundaries, delegation and healthier working relationships.",
  },
  "Strategic Decision Making": {
    description:
      "Approach important decisions with biblical wisdom for counsel, risk, preparation, timing and long-term thinking.",
  },
  "Scaling & Growth Pressures": {
    description:
      "Discover principles for delegation, structure, stewardship and sustainable expansion without losing operational clarity.",
  },
  "Leadership Burnout": {
    description:
      "Explore biblical wisdom for sustainable leadership, rest, delegation, resilience and long-term effectiveness.",
  },
};

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  try {
    const found = await getChallengeBySlug(slug);
    if (found) return pageMetadata(found.name, `Biblical wisdom for a business challenge: ${found.name}.`, `/challenges/${slug}`);
  } catch {
    // The page itself reports a challenge that cannot be loaded; the tab falls back to a plain name.
  }
  return { title: "Challenge" };
}

export default async function ChallengeDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const token = await getServerMemberToken();

  // The API says which challenge this address stands for, then sends only
  // that challenge's Nuggets. The whole catalogue used to be loaded for both.
  let found: Awaited<ReturnType<typeof getChallengeBySlug>> = null;
  let nuggets: Nugget[] = [];
  let others: Array<{ title: string; slug: string; count: number }> = [];

  try {
    found = await getChallengeBySlug(slug);
  } catch (error) {
    console.error("Failed to load the challenge:", error);
  }

  if (!found) {
    notFound();
  }

  const challenge = found.name;

  try {
    const [members, popular] = await Promise.all([
      getPublishedNuggets(token, await getServerVisitorHeaders(), { challenge }),
      getChallengePage({ limit: 7 }),
    ]);
    nuggets = members;
    others = popular.items
      .filter((item) => item.name !== challenge)
      .map((item) => ({ title: item.name, slug: item.slug, count: item.count }));
  } catch (error) {
    console.error(
      "Failed to load challenge Nuggets:",
      error,
    );
  }

  const challengeNuggets = nuggets;

  const sortedSolutions = [
    ...challengeNuggets,
  ].sort((a, b) => {
    if (a.isGold && !b.isGold) {
      return -1;
    }
    if (!a.isGold && b.isGold) {
      return 1;
    }
    return 0;
  });

  // The list is drawn 24 to a page (lib/card-pages.ts).
  const { items: pageNuggets, page: challengePageNumber, pages: challengePages } = cardPage(sortedSolutions, query.page);

  const description =
    challengeCopy[challenge]
      ?.description ??
    `Explore biblical business wisdom and practical marketplace principles for navigating ${challenge.toLowerCase()}.`;

  // The most used other challenges, counted by the API.
  const relatedChallenges = others.slice(0, 5);

  return (
    <div className="min-h-screen bn-cream-page bg-[#F5F0E8] text-[#211E19]">
      <Navbar />

      <main>
        <section className="border-b border-white/[0.06]">
          <div className="mx-auto max-w-[1280px] px-5 py-14 sm:px-8 lg:px-10 lg:py-16">
            <Link
              href="/library?tab=Challenges"
              className="text-[13px] font-medium text-[#E28906] transition hover:text-[#E28906]"
            >
              ← Challenges
            </Link>

            <div className="mt-7 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-[820px]">
                <p className="text-[13px] font-semibold uppercase tracking-[0.12em] text-[#E28906]">
                  I Need Wisdom About...
                </p>

                <h1 className="bn-hero-title mt-3 font-serif text-[40px] leading-tight text-[#FAF9F6]">
                  {challenge}
                </h1>

                <p className="mt-4 max-w-[800px] text-[14px] leading-7 text-white/50">
                  {description}
                </p>

                <p className="mt-3 text-[13px] text-white/35">
                  {challengeNuggets.length}{" "}
                  {challengeNuggets.length === 1
                    ? "published Nugget"
                    : "published Nuggets"}
                </p>
              </div>

              <FollowChallengeButton challenge={challenge} />
            </div>
          </div>
        </section>

        <section className="bn-challenge-content mx-auto max-w-[1280px] px-5 py-12 sm:px-8 lg:px-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-serif text-[28px] leading-tight">
                Curated Blueprint Solutions
              </h2>

              <p className="mt-2 text-[14px] leading-6 text-white/45">
                Biblical strategies selected for this marketplace challenge.
              </p>
            </div>
          </div>

          {sortedSolutions.length > 0 ? (
            <div id="challenge-nuggets" role="region" aria-label="Challenge Nuggets" className={`mt-7 scroll-mt-24 ${cardStyles.grid} ${cardStyles.nuggets} ${cardStyles.fourColumns}`}>
              {pageNuggets.map((nugget) => (
                <Link
                  key={nugget.slug}
                  href={`/nugget/${nugget.slug}`}
                  className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-white/10 bg-[#111111] transition hover:border-[#E28906]/45"
                >
                  <div className="relative h-[165px] shrink-0 overflow-hidden">
                    <Image
                      src={nugget.image}
                      alt={nugget.title}
                      fill
                      sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                      className="object-cover transition duration-500 group-hover:scale-[1.03]"
                    />

                    {nugget.isGold && (
                      <span className="absolute right-3 top-3 rounded border border-[#E28906]/50 bg-[#080808]/90 px-2.5 py-1.5 text-[13px] font-semibold text-[#E28906]">
                        GOLD
                      </span>
                    )}
                  </div>

                  <div className="flex min-h-0 flex-1 flex-col p-5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="min-w-0 line-clamp-1 text-[13px] font-semibold uppercase tracking-[0.06em] text-[#E28906]">
                        {displayTopicName(nugget.tag || nugget.topic)}
                      </span>

                      {nuggetHasAudio(nugget) && (
                      <span className="flex shrink-0 items-center gap-1.5 text-[13px] text-white/35">
                        <Clock3 size={13} />
                        {nugget.duration}
                      </span>
                      )}
                    </div>

                    <h3 className="bn-nugget-card-title mt-3 line-clamp-2 break-words font-serif">
                      {nugget.title}
                    </h3>

                    <p className="mt-3 text-[13px] leading-5 text-white/40">
                      {nugget.scriptureRef}
                    </p>

                    <span className="mt-auto inline-flex items-center gap-2 pt-5 text-[13px] font-medium text-[#E28906]">
                      {nuggetCardLabel(nugget)}
                      <ArrowRight size={13} />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="mt-7 rounded-xl border border-white/10 bg-[#111111] p-8 text-center">
              <h3 className="font-serif text-[20px]">
                No solutions published yet
              </h3>

              <p className="mt-2 text-[14px] text-white/45">
                Nuggets associated with this challenge will appear here automatically.
              </p>
            </div>
          )}

          <CardPager
            label="Challenge pages"
            path={`/challenges/${slug}`}
            page={challengePageNumber}
            pages={challengePages}
            anchor="challenge-nuggets"
          />

          {relatedChallenges.length > 0 && (
            <section className="mt-12 border-t border-white/[0.06] pt-10">
              <h2 className="font-serif text-[28px]">
                Related Marketplace Challenges
              </h2>

              <p className="mt-2 text-[14px] text-white/45">
                Explore other business situations covered by the Wisdom Archive.
              </p>

              <div className="mt-6 flex flex-wrap gap-3">
                {relatedChallenges.map((item) => (
                  <Link
                    key={item.title}
                    href={`/challenges/${slugify(item.title)}`}
                    className="bn-button group inline-flex items-center gap-3 rounded-lg border border-white/10 bg-[#111111] px-4 py-3 transition hover:border-[#E28906]/45"
                  >
                    <span className="text-[13px] text-white/65 transition group-hover:text-white">
                      {item.title}
                    </span>

                    <span className="rounded-full bg-white/[0.06] px-2 py-1 text-[13px] text-white/35">
                      {item.count}
                    </span>

                    <ArrowRight
                      size={13}
                      className="text-[#E28906]"
                    />
                  </Link>
                ))}
              </div>
            </section>
          )}
        </section>
      </main>

      <Footer />
    </div>
  );
}
