"use client";

import { useState } from "react";
import { Check, Share2 } from "lucide-react";

/*
 * Shares the Nugget's own page. Phones and tablets get their native share
 * sheet; everywhere else the link is copied to the clipboard.
 */
export default function ShareNuggetButton({ slug, title }: { slug: string; title: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  async function share() {
    const url = `${window.location.origin}/nugget/${encodeURIComponent(slug)}`;

    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        // The visitor closed the share sheet: nothing else to do.
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }

    window.setTimeout(() => setStatus("idle"), 3000);
  }

  return (
    <button
      type="button"
      onClick={share}
      className="bn-button flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-[14px] text-white/65 transition hover:bg-white/[0.04] hover:text-[#E28906]"
    >
      {status === "copied" ? (
        <Check size={16} className="text-[#E28906]" />
      ) : (
        <Share2 size={16} className="text-[#E28906]" />
      )}

      <span aria-live="polite">
        {status === "copied" ? "Link copied" : status === "failed" ? "Could not copy the link" : "Share Commentary"}
      </span>
    </button>
  );
}
