import { notFound, redirect } from "next/navigation";
import { nuggetMetadata } from "@/lib/nugget-metadata";

import Navbar from "@/components/navbar";
import Footer from "@/components/Footer";
import FullAudioPlayer from "@/components/FullAudioPlayer";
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

import type { Nugget } from "@/types/nugget";

type AudioNugget = Nugget & {
  audioUrl?: string | null;
  commentaryAudioUrl?: string | null;
  audioImage?: string | null;
};

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  // This page asks the API for the Nugget whoever is visiting, so naming the tab from it costs nothing more.
  return nuggetMetadata((await params).id);
}

export default async function AudioPlayerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const token =
    await getServerMemberToken();

  // The API decides who may open this Nugget (see app/nugget/[id]/page.tsx).
  const visitorHeaders =
    await getServerVisitorHeaders();

  let nugget: AudioNugget | null = null;
  let nuggets: AudioNugget[] = [];

  try {
    const [current, all] = await Promise.all([
      getNuggetBySlugFromApi(
        id,
        token,
        visitorHeaders,
      ),
      // "Up next" only ever lists Nuggets that have narration.
      getPublishedNuggets(
        token,
        visitorHeaders,
        { audio: true },
      ).catch(() => []),
    ]);

    nugget = current as AudioNugget;
    nuggets = all as AudioNugget[];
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
      "Could not load audio player:",
      error,
    );
  }

  if (!nugget) {
    notFound();
  }

  const sameTopic = nuggets.filter(
    (item) =>
      item.slug !== nugget.slug &&
      item.topic === nugget.topic,
  );

  const others = nuggets.filter(
    (item) =>
      item.slug !== nugget.slug &&
      item.topic !== nugget.topic,
  );

  const queue = [
    ...sameTopic,
    ...others,
  ].slice(0, 3);

  const audioSrc =
    nugget.nuggetAudioUrl ||
    nugget.commentaryAudioUrl ||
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

      <FullAudioPlayer
        key={nugget.slug}
        nugget={nugget}
        queue={queue}
        audioSrc={audioSrc}
        coverImage={
          nugget.audioImage || nugget.image ||
          "/media-placeholder.svg"
        }
      />

      <Footer />
    </div>
    </NuggetAccessExpiryGate>
  );
}