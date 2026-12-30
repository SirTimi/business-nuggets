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
  CHALLENGE_FOLLOWS_PATH,
  CHALLENGE_UNFOLLOW_PATH,
  LOCAL_CHALLENGE_FOLLOWS_KEY,
  followedChallengeNames,
  followsChallenge,
  localChallengesLeft,
  localChallengesToMove,
  readLocalChallengeFollows,
} from "@/lib/challenge-follows";

/*
 * Challenge follows are saved to the member's account, like topic follows:
 * they show on every device and feed the recommendations. This button used
 * to write to this browser's storage only.
 *
 * A visitor who is not signed in is taken to sign in first, and comes back
 * to this page afterwards.
 */
export default function FollowChallengeButton({
  challenge,
}: {
  challenge: string;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const [signedIn, setSignedIn] = useState(false);
  const [followed, setFollowed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<"" | "saved" | "removed" | "failed" | "full">("");

  useEffect(() => {
    let active = true;

    async function load() {
      const hasSession = Boolean(localStorage.getItem("token"));
      if (active) setSignedIn(hasSession);
      if (!hasSession) return;

      try {
        const response = await fetch(CHALLENGE_FOLLOWS_PATH, { cache: "no-store" });
        if (!response.ok) return;
        const onAccount = followedChallengeNames(await response.json().catch(() => null));
        if (active) setFollowed(followsChallenge(onAccount, challenge));

        // Follows made on this browser before they were saved to the account
        // are moved across. One the account accepted, or refused for good
        // (the challenge no longer exists), is forgotten here; one whose
        // request failed stays for next time.
        const local = readLocalChallengeFollows(localStorage);
        if (local.length === 0) return;

        const settled: string[] = [];
        let movedThisOne = false;
        for (const name of localChallengesToMove(local, onAccount)) {
          const status = await fetch(CHALLENGE_FOLLOWS_PATH, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ challenge: name }),
          }).then((result) => result.status).catch(() => 0);
          if ((status >= 200 && status < 300) || status === 404) settled.push(name);
          if (status >= 200 && status < 300 && name === challenge.trim()) movedThisOne = true;
        }

        const left = localChallengesLeft(local, onAccount, settled);
        if (left.length === 0) localStorage.removeItem(LOCAL_CHALLENGE_FOLLOWS_KEY);
        else localStorage.setItem(LOCAL_CHALLENGE_FOLLOWS_KEY, JSON.stringify(left));

        if (active && movedThisOne) setFollowed(true);
      } catch {
        /* The button still works; it just starts as "Follow Challenge". */
      }
    }

    void load();
    return () => { active = false; };
  }, [challenge]);

  async function toggleFollow() {
    if (!signedIn) {
      router.push(loginFor(pathname || "/library"));
      return;
    }

    setBusy(true);
    setNote("");

    try {
      const response = await fetch(followed ? CHALLENGE_UNFOLLOW_PATH : CHALLENGE_FOLLOWS_PATH, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challenge }),
      });

      if (response.status === 401) {
        router.push(loginFor(pathname || "/library"));
        return;
      }
      // The account already follows as many challenges as it can hold.
      if (!followed && response.status === 400) {
        setNote("full");
        return;
      }
      if (!response.ok) throw new Error("Follow request failed");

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
          ? "Following Challenge"
          : "Follow Challenge"}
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
        {note === "full" && "You follow as many challenges as an account can hold. Unfollow one first."}
        {note === "" && !signedIn && "Sign in to follow challenges on every device."}
      </p>
    </div>
  );
}
