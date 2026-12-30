"use client";

import {
  Bookmark,
  Check,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useState,
} from "react";

import { loginFor } from "@/lib/auth-return";
import {
  FOLLOWS_PATH,
  isFollowing,
  localFollowsToMove,
  readLocalFollows,
} from "@/lib/topic-follows";

/*
 * Follows are saved to the member's account, so they show on every device
 * and feed the Home and Recommendations pages. This button used to write to
 * this browser's storage only, which the rest of the site never read.
 *
 * A visitor who is not signed in is taken to sign in first, and comes back
 * to this page afterwards.
 */
export default function FollowTopicButton({
  topic,
}: {
  topic: string;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const [signedIn, setSignedIn] = useState(false);
  const [followed, setFollowed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<"" | "saved" | "removed" | "failed">("");

  useEffect(() => {
    let active = true;

    async function load() {
      const hasSession = Boolean(localStorage.getItem("token"));
      if (active) setSignedIn(hasSession);
      if (!hasSession) return;

      try {
        const response = await fetch(FOLLOWS_PATH, { cache: "no-store" });
        if (!response.ok) return;
        const saved: unknown = await response.json().catch(() => []);
        if (active) setFollowed(isFollowing(saved, topic));

        // Follows made on this browser before they were saved to the
        // account are moved across once, then forgotten here.
        const toMove = localFollowsToMove(readLocalFollows(localStorage), saved);
        for (const name of toMove) {
          await fetch(FOLLOWS_PATH, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ topic: name }),
          }).catch(() => undefined);
        }
        localStorage.removeItem("followedTopics");
        if (active && isFollowing(toMove.map((name) => ({ topic: name })), topic)) setFollowed(true);
      } catch {
        /* The button still works; it just starts as "Follow Topic". */
      }
    }

    void load();
    return () => { active = false; };
  }, [topic]);

  async function toggleFollow() {
    if (!signedIn) {
      router.push(loginFor(pathname || "/library"));
      return;
    }

    setBusy(true);
    setNote("");

    try {
      const response = followed
        ? await fetch(`${FOLLOWS_PATH}/${encodeURIComponent(topic)}`, { method: "DELETE" })
        : await fetch(FOLLOWS_PATH, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ topic }),
          });

      if (response.status === 401) {
        router.push(loginFor(pathname || "/library"));
        return;
      }
      // Unfollowing something that is already unfollowed is still "unfollowed".
      if (!response.ok && !(followed && response.status === 404)) throw new Error("Follow request failed");

      setFollowed(!followed);
      setNote(followed ? "removed" : "saved");
    } catch {
      setNote("failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex w-fit flex-col items-start gap-2">
      <button
        type="button"
        onClick={() => void toggleFollow()}
        disabled={busy}
        aria-pressed={followed}
        className={`inline-flex min-h-11 w-fit items-center gap-2 rounded-lg px-5 text-[13px] font-semibold transition disabled:opacity-60 ${
          followed
            ? "border border-[#E28906] bg-transparent text-[#E28906]"
            : "bg-[#E28906] text-[#080808] hover:bg-[#E28906]"
        }`}
      >
        {followed ? (
          <Check size={15} />
        ) : (
          <Bookmark size={15} />
        )}

        {followed
          ? "Following Topic"
          : "Follow Topic"}
      </button>

      <p aria-live="polite" className="min-h-[18px] max-w-[260px] text-[12px] leading-[18px] text-white/55">
        {note === "saved" && (
          <>
            Saved to your account.{" "}
            <Link href="/library/account" className="text-[#E28906] underline underline-offset-2">
              Manage follows
            </Link>
          </>
        )}
        {note === "removed" && "Removed from your account."}
        {note === "failed" && "Could not update this. Please try again."}
        {note === "" && !signedIn && "Sign in to follow topics on every device."}
      </p>
    </div>
  );
}
