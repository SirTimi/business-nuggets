import { displayTopicName } from "@/lib/topic-display";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Search,
} from "lucide-react";

import Navbar from "@/components/navbar";
import Footer from "@/components/Footer";

import { getPublishedNuggets } from "@/lib/nuggets-api";
import { getServerMemberToken, getServerVisitorHeaders } from "@/lib/server-member-token";

import type { Nugget } from "@/types/nugget";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("Musicals", "Audio teachings from Business Nuggets set to cinematic soundtracks and ambient soundscapes.", "/musicals");

type MusicalNugget = Nugget & {
  musicalTitle?: string | null;
  musicalImage?: string | null;
  musicalAudioUrl?: string | null;
  audioUrl?: string | null;
  featured?: boolean;
};

const musicalImages = [
  "/media-placeholder.svg",
  "/media-placeholder.svg",
  "/media-placeholder.svg",
  "/media-placeholder.svg",
];

function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function getMusicalImage(
  nugget: MusicalNugget,
  index: number,
) {
  return (
    nugget.musicalImage ??
    musicalImages[index % musicalImages.length]
  );
}

export default async function MusicalsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q = "" } =
    await searchParams;
  const token =
    await getServerMemberToken();

  let nuggets: MusicalNugget[] = [];
  let loadError = false;

  try {
    nuggets =
      (await getPublishedNuggets(
        token,
        await getServerVisitorHeaders(),
        // Only Nuggets that have a musical track.
        { music: true },
      )) as MusicalNugget[];
  } catch (error) {
    console.error(
      "Failed to load Musicals:",
      error,
    );
    loadError = true;
  }

  const musicalNuggets = nuggets.filter(
    (nugget) =>
      Boolean(
        nugget.musicalAudioUrl ||
          nugget.audioUrl ||
          nugget.duration,
      ),
  );

  const featured =
    musicalNuggets.find(
      (nugget) => nugget.featured,
    ) ??
    musicalNuggets.find(
      (nugget) => nugget.isGold,
    ) ??
    musicalNuggets[0] ??
    null;

  const normalizedQuery = normalize(q);

  const archive =
    musicalNuggets
      .filter(
        (nugget) =>
          nugget.slug !==
          featured?.slug,
      )
      .filter((nugget) => {
        if (!normalizedQuery) {
          return true;
        }

        const searchable = normalize(
          [
            nugget.musicalTitle ?? "",
            nugget.title,
            nugget.topic,
            nugget.tag,
            nugget.book,
            nugget.scriptureRef,
          ].join(" "),
        );

        return searchable.includes(
          normalizedQuery,
        );
      });

  return (
    <div className="min-h-screen bn-cream-page bg-[#F5F0E8] text-[#211E19]">
      <Navbar />

      <main className="mx-auto max-w-[1280px] px-5 py-12 sm:px-8 lg:px-10 lg:py-14">
        <section>
          <Link
            href="/library"
            className="text-[13px] font-medium text-[#E28906] transition hover:text-[#E28906]"
          >
            ← Library
          </Link>

          <h1 className="bn-hero-title mt-5 font-serif text-[40px] leading-tight">
            Wisdom Cinematic Musicals
          </h1>

          <p className="mt-3 max-w-[720px] text-[14px] leading-6 text-white/45">
            Immersive audio teachings layered over professional cinematic soundtracks and ambient soundscapes.
          </p>
        </section>

        {loadError && (
          <div className="mt-8 rounded-xl border border-[#B54A4A]/35 bg-[#B54A4A]/10 p-5 text-[14px] text-[#E2A2A2]">
            Could not load the Musical Archive. Make sure the backend is running.
          </div>
        )}

        {!loadError && featured && (
          <section className="mt-9 overflow-hidden rounded-xl border border-[#E28906]/60 bg-[#111111] p-5 sm:p-6">
            <div className="grid gap-7 md:grid-cols-[280px_minmax(0,1fr)] md:items-center">
              <div className="relative aspect-square overflow-hidden rounded-lg">
                <Image
                  src={getMusicalImage(featured, 0)}
                  alt={
                    featured.musicalTitle ??
                    featured.title
                  }
                  fill
                  priority
                  sizes="280px"
                  className="object-cover"
                />

                {featured.isGold && (
                  <span className="absolute right-3 top-3 rounded border border-[#E28906]/50 bg-[#080808]/90 px-2.5 py-1.5 text-[13px] font-semibold text-[#E28906]">
                    GOLD
                  </span>
                )}
              </div>

              <div>
                <p className="text-[13px] font-semibold uppercase tracking-[0.1em] text-[#E28906]">
                  Featured Suite · {featured.scriptureRef}
                </p>

                <h2 className="mt-3 max-w-[720px] font-serif text-[28px] leading-tight">
                  {featured.musicalTitle ?? featured.title}
                </h2>

                <p className="mt-3 text-[13px] text-white/45">
                  {displayTopicName(featured.topic)}
                </p>

                {featured.keyPrinciple && (
                  <p className="mt-4 max-w-[720px] text-[14px] leading-6 text-white/45">
                    {featured.keyPrinciple}
                  </p>
                )}

                <div className="mt-6 flex flex-wrap gap-3">
                  <Link
                    href={`/nugget/${featured.slug}/musical`}
                    className="bn-button inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#E28906] px-5 text-[13px] font-semibold text-[#080808] transition hover:bg-[#E28906]"
                  >
                    Open Musical
                    <ArrowRight size={14} />
                  </Link>

                  <Link
                    href={`/nugget/${featured.slug}`}
                    className="bn-button inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/15 px-5 text-[13px] font-medium text-white/65 transition hover:border-[#E28906]/50 hover:text-white"
                  >
                    Read Exposition
                  </Link>
                </div>
              </div>
            </div>
          </section>
        )}

        <section className="mt-10">
          <p className="mb-3 text-[13px] font-medium text-white/60">
            Discover a musical
          </p>

          <form
            action="/musicals"
            method="get"
            className="relative"
          >
            <Search
              size={17}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30"
            />

            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Search title, creator or scripture..."
              className="h-12 w-full rounded-lg border border-white/10 bg-[#181818] pl-11 pr-4 text-[14px] text-white outline-none placeholder:text-white/25 focus:border-[#E28906]/55"
            />
          </form>
        </section>

        <section className="mt-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-serif text-[28px]">
                Explore the Musical Archive
              </h2>

              {q && (
                <p className="mt-2 text-[13px] text-white/40">
                  {archive.length}{" "}
                  {archive.length === 1
                    ? "result"
                    : "results"}{" "}
                  for “{q}”
                </p>
              )}
            </div>

            {q && (
              <Link
                href="/musicals"
                className="text-[13px] font-medium text-[#E28906]"
              >
                Clear search
              </Link>
            )}
          </div>

          {archive.length > 0 ? (
            <div className="mt-6 space-y-4">
              {archive.map((nugget, index) => (
                <article
                  key={nugget.slug}
                  className="flex flex-col gap-4 rounded-xl border border-white/10 bg-[#111111] p-4 transition hover:border-[#E28906]/35 sm:flex-row sm:items-center"
                >
                  <Link
                    href={`/nugget/${nugget.slug}/musical`}
                    className="relative h-[88px] w-full shrink-0 overflow-hidden rounded-lg sm:w-[105px]"
                  >
                    <Image
                      src={getMusicalImage(
                        nugget,
                        index + 1,
                      )}
                      alt={
                        nugget.musicalTitle ??
                        nugget.title
                      }
                      fill
                      sizes="105px"
                      className="object-cover"
                    />

                    {nugget.isGold && (
                      <span className="absolute right-1.5 top-1.5 rounded border border-[#E28906]/50 bg-[#080808]/90 px-1.5 py-0.5 text-[13px] font-bold text-[#E28906]">
                        GOLD
                      </span>
                    )}
                  </Link>

                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/nugget/${nugget.slug}/musical`}
                      className="font-serif text-[18px] leading-6 transition hover:text-[#E28906]"
                    >
                      {nugget.musicalTitle ?? nugget.title}
                    </Link>

                    <p className="mt-1 text-[13px] text-white/40">
                      {nugget.scriptureRef} · {displayTopicName(nugget.topic)}
                    </p>
                  </div>

                  <span className="shrink-0 text-[13px] text-white/35">
                    {nugget.duration}
                  </span>

                  <Link
                    href={`/nugget/${nugget.slug}/musical`}
                    className="inline-flex shrink-0 items-center gap-2 text-[13px] font-medium text-[#E28906] transition hover:text-[#E28906]"
                  >
                    Open Musical
                    <ArrowRight size={13} />
                  </Link>
                </article>
              ))}
            </div>
          ) : !loadError ? (
            <div className="mt-6 rounded-xl border border-white/10 bg-[#111111] p-9 text-center">
              <h3 className="font-serif text-[20px]">
                No Musicals found
              </h3>

              <p className="mt-2 text-[14px] text-white/45">
                {q
                  ? "Try another title, Scripture reference or business topic."
                  : "Published Musical teachings will appear here automatically."}
              </p>
            </div>
          ) : null}

          <div className="mt-8 flex flex-wrap gap-6">
            <Link
              href="/library?tab=Topics+Index"
              className="inline-flex items-center gap-2 text-[13px] font-medium text-[#E28906]"
            >
              Explore Topics
              <ArrowRight size={13} />
            </Link>

            <Link
              href="/library?tab=Scripture+Matrix"
              className="inline-flex items-center gap-2 text-[13px] font-medium text-[#E28906]"
            >
              Browse Scripture Index
              <ArrowRight size={13} />
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
