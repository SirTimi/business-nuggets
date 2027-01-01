import { notFound, redirect } from "next/navigation";

import Navbar from "@/components/navbar";
import Footer from "@/components/Footer";
import MusicalView from "@/components/MusicalView";
import PremiumNuggetGate from "@/components/PremiumNuggetGate";
import NuggetAccessExpiryGate from "@/components/NuggetAccessExpiryGate";
import NuggetAccessLimitGate from "@/components/NuggetAccessLimitGate";

import {
  getNuggetBySlugFromApi,
  getPublishedNuggets,
  PremiumRequiredError,
  NuggetAccessError,
} from "@/lib/nuggets-api";
import {
  getServerMemberToken,
  getServerVisitorHeaders,
} from "@/lib/server-member-token";

import { selectRelatedMusicals } from "@/lib/related-musicals";
import type { Nugget } from "@/types/nugget";

type MusicalNugget = Nugget & {
  audioUrl?: string | null;
  musicalAudioUrl?: string | null;
  musicalImage?: string | null;
  musicalTitle?: string | null;
};

export default async function MusicalPage({
  params,
}: {
  params: Promise<{
    id: string;
  }>;
}) {
  const { id } = await params;
  const token =
    await getServerMemberToken();

  // The API decides who may open this Nugget (see app/nugget/[id]/page.tsx).
  const visitorHeaders =
    await getServerVisitorHeaders();

  let nugget: MusicalNugget | null =
    null;

  let nuggets: MusicalNugget[] = [];

  try {
    const [current, all] =
      await Promise.all([
        getNuggetBySlugFromApi(
          id,
          token,
          visitorHeaders,
        ),
        // Related musicals only ever lists Nuggets that have a musical track.
        getPublishedNuggets(
          token,
          visitorHeaders,
          { music: true },
        ).catch(() => []),
      ]);

    nugget =
      current as MusicalNugget;

    nuggets =
      all as MusicalNugget[];
  } catch (error) {
    if (error instanceof PremiumRequiredError) {
      return <PremiumNuggetGate guest={!token} nugget={error.teaser} />;
    }
    if (error instanceof NuggetAccessError && error.code === "ACCOUNT_REQUIRED") {
      return <PremiumNuggetGate accountFor={`/nugget/${id}`} nugget={error.teaser} />;
    }
    if (error instanceof NuggetAccessError) {
      return <NuggetAccessLimitGate message={error.message} nugget={error.teaser} />;
    }

    console.error(
      "Could not load Musical:",
      error,
    );
  }

  if (!nugget) {
    notFound();
  }

  const related = selectRelatedMusicals(nugget, nuggets);

  const audioSrc =
    nugget.musicalAudioUrl ||
    nugget.audioUrl ||
    null;

  // A full-screen player with nothing to play is a dead end: go to the Nugget.
  if (!audioSrc) {
    redirect(`/nugget/${encodeURIComponent(nugget.slug)}`);
  }

  return (
    <NuggetAccessExpiryGate expiresAt={nugget.accessExpiresAt} planEndsAt={nugget.planEndsAt} durationHours={nugget.accessDurationHours} restored={nugget.accessRestored}>
    <div className="min-h-screen bn-cream-page bg-[#F5F0E8] text-[#211E19]">
      <Navbar />

      <MusicalView
        key={nugget.slug}
        nugget={nugget}
        related={related}
        audioSrc={audioSrc}
        coverImage={
          nugget.musicalImage || nugget.image ||
          "/media-placeholder.svg"
        }
      />

      <Footer />
    </div>
    </NuggetAccessExpiryGate>
  );
}