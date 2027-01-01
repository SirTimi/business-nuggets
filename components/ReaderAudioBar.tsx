"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Maximize2, Pause, Play, Repeat2, Shuffle, SkipBack, SkipForward, Volume2, VolumeX } from "lucide-react";
import { useGlobalAudioPlayer } from "@/components/GlobalAudioPlayerProvider";
import { audioTime } from "@/lib/use-audio-playback";
import { displayTopicName } from "@/lib/topic-display";
import { getPublishedNuggets } from "@/lib/nuggets-api";
import type { Nugget } from "@/types/nugget";

export default function ReaderAudioBar({ title, subtitle, slug, coverImage, audioSrc: commentarySrc, musicSrc }: {
  title: string; subtitle: string; slug: string; coverImage: string;
  /** The spoken commentary, when one has been recorded. */
  audioSrc: string | null;
  /** The Nugget's music, played from this bar when there is no commentary yet. */
  musicSrc?: string | null;
}) {
  const player = useGlobalAudioPlayer();
  // With no commentary the bar plays the music instead of sitting there switched off.
  const musicOnly = !commentarySrc && Boolean(musicSrc);
  const audioSrc = commentarySrc || musicSrc || null;
  const isCurrentTrack = Boolean(audioSrc && player.track?.src === audioSrc);
  const playing = isCurrentTrack && player.playing;
  const currentTime = isCurrentTrack ? player.currentTime : 0;
  const duration = isCurrentTrack ? player.duration : 0;
  const muted = isCurrentTrack && player.muted;
  const repeat = isCurrentTrack && player.repeat;
  const audioError = isCurrentTrack ? player.error : "";
  function togglePlay() {
    if (!audioSrc) return;
    if (isCurrentTrack) {
      void player.togglePlay();
      return;
    }
    void player.playTrack({
      src: audioSrc,
      title,
      subtitle,
      slug,
      coverImage,
      kind: musicOnly ? "music" : "nugget",
      href: `/nugget/${slug}/reader`,
    });
  }
  function seekTo(value: number) {
    if (isCurrentTrack) player.seekTo(value);
  }
  const router = useRouter();
  const [tracks, setTracks] = useState<Nugget[]>([]);
  const [shuffle, setShuffle] = useState(false);
  useEffect(() => {
    if (!audioSrc) return;
    player.registerLocalControl(audioSrc, true);
    return () => player.registerLocalControl(audioSrc, false);
  }, [audioSrc, player.registerLocalControl]);

  useEffect(() => {
    let active = true;
    // Previous / next only move between Nuggets that have narration.
    void getPublishedNuggets(undefined, undefined, { audio: true }).then(data => {
      if (active) setTracks(data.filter(item => item.nuggetAudioUrl && !item.locked));
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  function move(direction: number) {
    const candidates = tracks.filter(item => item.slug !== slug);
    if (!candidates.length) return;
    const index = tracks.findIndex(item => item.slug === slug);
    const next = shuffle ? candidates[Math.floor(Math.random() * candidates.length)] : tracks[(index + direction + tracks.length) % tracks.length];
    if (next) {
      if (next.nuggetAudioUrl) {
        void player.playTrack({
          src: next.nuggetAudioUrl,
          title: next.title,
          subtitle: `${next.scriptureRef} · ${displayTopicName(next.topic)}`,
          slug: next.slug,
          coverImage: next.image,
          kind: "nugget",
          href: `/nugget/${next.slug}/reader`,
        });
      }
      router.push(`/nugget/${next.slug}/reader`);
    }
  }
  // Nothing to play at all: no bar, rather than controls that do nothing.
  if (!audioSrc) return null;

  return (
      <div className="fixed inset-x-0 bottom-0 z-50 border-t border-[#DDD2C0] bg-[#F5F0E8]">
        <div className="mx-auto flex min-h-[82px] max-w-[1180px] items-center gap-5 px-5 sm:px-8 lg:px-10">
          <div className="flex min-w-0 items-center gap-3 sm:w-[270px]">
            <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded">
              <Image
                src={coverImage}
                alt=""
                fill
                sizes="44px"
                className="object-cover"
              />
            </div>

            <div className="min-w-0">
              <p className="truncate font-serif text-[13px] font-semibold text-[#15120E]">
                {title}
              </p>

              <p className="mt-1 truncate text-[11px] text-[#6D655B]">
                {subtitle}
              </p>
            </div>
          </div>

          <div className="hidden min-w-0 flex-1 flex-col items-center md:flex">
            <div className="flex items-center gap-4">
              <button
                type="button"
                aria-label="Shuffle"
                aria-pressed={shuffle}
                disabled={tracks.length < 2}
                onClick={() => setShuffle(value => !value)}
                className="text-[#6D655B] transition hover:text-[#15120E]"
              >
                <Shuffle size={14} className={shuffle ? "text-[#E28906]" : undefined} />
              </button>

              <button
                type="button"
                aria-label="Previous track"
                disabled={tracks.length < 2}
                onClick={() => move(-1)}
                className="text-[#6D655B] transition hover:text-[#15120E]"
              >
                <SkipBack size={15} />
              </button>

              <button
                type="button"
                aria-label={playing ? "Pause" : "Play"}
                disabled={!audioSrc}
                onClick={togglePlay}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E28906] text-[#15120E]"
              >
                {playing ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
              </button>

              <button
                type="button"
                aria-label="Next track"
                disabled={tracks.length < 2}
                onClick={() => move(1)}
                className="text-[#6D655B] transition hover:text-[#15120E]"
              >
                <SkipForward size={15} />
              </button>

              <button
                type="button"
                aria-label="Repeat"
                aria-pressed={repeat}
                disabled={!audioSrc || !isCurrentTrack}
                onClick={() => isCurrentTrack && player.toggleRepeat()}
                className="text-[#6D655B] transition hover:text-[#15120E]"
              >
                <Repeat2 size={14} className={repeat ? "text-[#E28906]" : undefined} />
              </button>
            </div>

            <div className="mt-2 flex w-full max-w-[520px] items-center gap-3">
              <span className="text-[10px] text-[#6D655B]">
                {audioTime(currentTime)}
              </span>

              <div className="relative h-[3px] flex-1 rounded-full bg-[#D8CDBB]">
                <div className="h-full rounded-full bg-[#E28906]" style={{ width: `${duration ? currentTime / duration * 100 : 0}%` }} />
                <input aria-label="Audio progress" type="range" min={0} max={duration || 1} value={currentTime} disabled={!duration || !isCurrentTrack} onChange={event => seekTo(Number(event.target.value))} className="absolute inset-x-0 -top-2 h-5 w-full cursor-pointer opacity-0" />
              </div>

              <span className="text-[10px] text-[#6D655B]">
                {audioTime(duration)}
              </span>
            </div>
          </div>

          <button
            type="button"
            aria-label={playing ? "Pause" : "Play"}
                disabled={!audioSrc}
                onClick={togglePlay}
            className="ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E28906] text-[#15120E] md:hidden"
          >
            {playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
          </button>

          <div className="hidden items-center justify-end gap-4 sm:w-[150px] md:flex">
            <button type="button" aria-label={muted ? "Unmute" : "Mute"} onClick={() => isCurrentTrack && player.toggleMute()} disabled={!audioSrc || !isCurrentTrack} className="text-[#6D655B] transition hover:text-[#15120E]">
              {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
            </button>

            <Link
              href={`/nugget/${slug}/${musicOnly ? "musical" : "audio"}`}
              aria-label="Full screen"
              className="text-[#6D655B] transition hover:text-[#15120E]"
            >
              <Maximize2 size={15} />
            </Link>
          </div>
        </div>
        {audioError
          ? <p role="status" className="mx-auto max-w-[1180px] px-5 pb-2 text-[12px] text-[#9A4B00] sm:px-8 lg:px-10">{audioError}</p>
          : musicOnly && <p className="mx-auto max-w-[1180px] px-5 pb-2 text-[12px] text-[#5F584E] sm:px-8 lg:px-10">Music. The spoken commentary for this Nugget has not been recorded yet.</p>}
      </div>
  );
}
