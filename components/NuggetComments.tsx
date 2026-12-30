"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { API_URL } from "@/lib/api";
import { loginFor } from "@/lib/auth-return";
import {
  COMMENT_MAX_LENGTH,
  appendComments,
  commentDateLabel,
  commentError,
  commentsUrl,
  isCommentPage,
  ownCommentsPath,
  type NuggetComment,
  type OwnComment,
} from "@/lib/comments";

/*
 * The comment section on a Nugget page.
 *
 * Anyone can read approved comments. A signed-in member can post one (it is
 * shown to others only after a moderator approves it) and report one.
 * A member's own comments that are still awaiting review are shown to them
 * alone, so a posted comment never looks lost.
 */

type Props = { nuggetId: string; slug: string };

export default function NuggetComments({ nuggetId, slug }: Props) {
  const [comments, setComments] = useState<NuggetComment[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const [authenticated, setAuthenticated] = useState(false);
  const [pending, setPending] = useState<OwnComment[]>([]);

  const [draft, setDraft] = useState("");
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState("");
  const [posted, setPosted] = useState(false);

  // Reporting: which comment is being confirmed, and what each report came to.
  const [confirming, setConfirming] = useState<number | null>(null);
  const [reporting, setReporting] = useState<number | null>(null);
  const [reportNotes, setReportNotes] = useState<Record<number, string>>({});
  // A report that did not go through. Kept apart from the acknowledgements
  // above so the Report control stays and the member can try again.
  const [reportFailures, setReportFailures] = useState<Record<number, string>>({});

  // Signing in or out in another tab, or on this page, reloads the section.
  useEffect(() => {
    const reload = () => setAttempt((value) => value + 1);
    const storage = (event: StorageEvent) => { if (event.key === "token" || event.key === "user") reload(); };
    window.addEventListener("auth-change", reload);
    window.addEventListener("storage", storage);
    return () => { window.removeEventListener("auth-change", reload); window.removeEventListener("storage", storage); };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function load() {
      try {
        const response = await fetch(commentsUrl(API_URL, nuggetId, 1), { cache: "no-store", signal });
        const data = await response.json().catch(() => null);
        if (!response.ok || !isCommentPage(data)) throw new Error(commentError(response.status, data, "Could not load comments."));
        if (signal.aborted) return;
        setComments(data.comments);
        setTotal(data.total);
        setHasMore(data.hasMore);
        setPage(1);
        setLoadError("");
        setLoaded(true);
      } catch (error) {
        if (!signal.aborted) setLoadError(error instanceof Error ? error.message : "Could not load comments.");
      }
    }

    // Who is reading, and their own comments still awaiting review. A failure
    // here only means the form shows the log-in link; the comments still load.
    async function loadMember() {
      try {
        const session = await fetch("/api/member/auth/session", { cache: "no-store", signal });
        const auth = await session.json().catch(() => null);
        const signedIn = session.ok && auth?.authenticated === true;
        if (signal.aborted) return;
        setAuthenticated(signedIn);
        if (!signedIn) { setPending([]); return; }

        const mine = await fetch(ownCommentsPath(nuggetId), { cache: "no-store", signal });
        const data = await mine.json().catch(() => null);
        if (!signal.aborted && mine.ok && Array.isArray(data)) setPending(data as OwnComment[]);
      } catch {
        if (!signal.aborted) setAuthenticated(false);
      }
    }

    void load();
    void loadMember();
    return () => controller.abort();
  }, [nuggetId, attempt]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    setLoadError("");
    try {
      const next = page + 1;
      const response = await fetch(commentsUrl(API_URL, nuggetId, next), { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (!response.ok || !isCommentPage(data)) throw new Error(commentError(response.status, data, "Could not load more comments."));
      setComments((shown) => appendComments(shown, data.comments));
      setTotal(data.total);
      setHasMore(data.hasMore);
      setPage(next);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not load more comments.");
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, loadingMore, nuggetId, page]);

  async function post() {
    const body = draft.trim();
    if (!body || posting) return;
    setPosting(true);
    setPostError("");
    setPosted(false);
    try {
      const response = await fetch("/api/member/proxy/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nuggetId, body }),
      });
      const data = await response.json().catch(() => null);
      if (response.status === 401) setAuthenticated(false);
      if (!response.ok || typeof data?.id !== "number") throw new Error(commentError(response.status, data, "Could not post your comment. Your text is still here; please try again."));
      setPending((shown) => [data as OwnComment, ...shown]);
      setDraft("");
      setPosted(true);
    } catch (error) {
      setPostError(error instanceof Error ? error.message : "Could not post your comment.");
    } finally {
      setPosting(false);
    }
  }

  async function report(id: number) {
    if (reporting !== null) return;
    setReporting(id);
    setReportFailures((failures) => {
      const rest = { ...failures };
      delete rest[id];
      return rest;
    });
    try {
      const response = await fetch(`/api/member/proxy/comments/${id}/report`, { method: "POST" });
      const data = await response.json().catch(() => null);
      if (response.status === 401) setAuthenticated(false);
      if (!response.ok) throw new Error(commentError(response.status, data, "Could not report this comment. Please try again."));
      setReportNotes((notes) => ({
        ...notes,
        [id]: data?.alreadyReported ? "You have already reported this comment." : "Reported. A moderator will review it.",
      }));
    } catch (error) {
      setReportFailures((failures) => ({ ...failures, [id]: error instanceof Error ? error.message : "Could not report this comment. Please try again." }));
    } finally {
      setReporting(null);
      setConfirming(null);
    }
  }

  const remaining = COMMENT_MAX_LENGTH - draft.length;

  return (
    <section id="comments" aria-labelledby="comments-title" className="mt-12 border-t border-black/15 pt-9">
      <h2 id="comments-title" className="bn-nugget-section-title font-serif text-[20px] leading-tight text-[#211E19]">
        Comments{loaded && total > 0 ? ` (${total})` : ""}
      </h2>

      {/* WRITE */}
      <div className="mt-5 rounded-xl border border-black/10 bg-white/50 p-4 sm:p-5">
        {authenticated ? (
          <>
            <label htmlFor="comment-body" className="block text-[13px] font-semibold text-[#211E19]">
              Add a comment
            </label>
            <textarea
              id="comment-body"
              rows={4}
              maxLength={COMMENT_MAX_LENGTH}
              value={draft}
              disabled={posting}
              onChange={(event) => { setDraft(event.target.value); setPosted(false); setPostError(""); }}
              placeholder="What did this teaching show you?"
              className="mt-2 w-full resize-y rounded-lg border border-black/15 bg-white p-3 text-[14px] leading-6 text-[#211E19] outline-none placeholder:text-[#8A8378] focus:border-[#E28906] disabled:opacity-60"
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[12px] leading-5 text-[#6B645A]">
                Comments appear once a moderator has approved them.
                {remaining <= 200 && <span className="ml-1 font-semibold text-[#79500A]">{remaining} characters left.</span>}
              </p>
              <button
                type="button"
                onClick={() => void post()}
                disabled={posting || !draft.trim()}
                className="bn-button rounded-lg bg-[#E28906] px-5 py-2.5 text-[13px] font-semibold text-[#15120E] transition hover:bg-[#D8B975] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {posting ? "Posting…" : "Post comment"}
              </button>
            </div>
            {postError && <p role="alert" className="mt-3 text-[13px] text-red-700">{postError}</p>}
            {posted && <p role="status" className="mt-3 text-[13px] text-emerald-800">Thank you. Your comment has been sent for review.</p>}
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] leading-6 text-[#4F4941]">Log in to add a comment or report one.</p>
            <Link
              href={loginFor(`/nugget/${slug}#comments`)}
              className="bn-button rounded-lg border border-[#E28906]/60 px-5 py-2.5 text-[13px] font-semibold text-[#79500A] transition hover:bg-[#E28906]/10"
            >
              Log in to comment
            </Link>
          </div>
        )}
      </div>

      {/* THE MEMBER'S OWN, AWAITING REVIEW */}
      {pending.length > 0 && (
        <ul className="mt-5 space-y-3" aria-label="Your comments awaiting review">
          {pending.map((comment) => (
            <li key={comment.id} className="rounded-xl border border-dashed border-[#E28906]/60 bg-[#E28906]/[0.06] p-4">
              <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#79500A]">Your comment · awaiting review</p>
              <p className="mt-2 whitespace-pre-line break-words text-[14px] leading-7 text-[#4F4941]">{comment.body}</p>
            </li>
          ))}
        </ul>
      )}

      {/* READ */}
      {!loaded && !loadError && <p role="status" className="mt-6 text-[13px] text-[#6B645A]">Loading comments…</p>}

      {loaded && comments.length === 0 && (
        <p className="mt-6 text-[14px] leading-7 text-[#6B645A]">No comments yet.</p>
      )}

      {comments.length > 0 && (
        <ul className="mt-6 divide-y divide-black/10">
          {comments.map((comment) => {
            const date = commentDateLabel(comment.createdAt);
            const note = reportNotes[comment.id];
            const failure = reportFailures[comment.id];
            return (
              <li key={comment.id} className="py-5 first:pt-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p className="text-[14px] font-semibold text-[#211E19]">{comment.authorName}</p>
                  {date && <time dateTime={comment.createdAt} className="text-[12px] text-[#6B645A]">{date}</time>}
                </div>

                <p className="mt-2 whitespace-pre-line break-words text-[14px] leading-7 text-[#4F4941]">{comment.body}</p>

                {comment.adminReply && (
                  <div className="mt-3 rounded-lg border-l-2 border-[#E28906] bg-[#E28906]/[0.07] px-4 py-3">
                    <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#79500A]">Reply from Business Nuggets</p>
                    <p className="mt-1 whitespace-pre-line break-words text-[14px] leading-7 text-[#4F4941]">{comment.adminReply}</p>
                  </div>
                )}

                {authenticated && (
                  <div className="mt-2 min-h-[20px] text-[12px]">
                    {note ? (
                      <p role="status" className="text-[#6B645A]">{note}</p>
                    ) : confirming === comment.id ? (
                      <span className="text-[#4F4941]">
                        Report this comment to the moderators?{" "}
                        <button type="button" disabled={reporting !== null} onClick={() => void report(comment.id)} className="bn-button font-semibold text-red-700 underline underline-offset-2 disabled:opacity-50">
                          {reporting === comment.id ? "Reporting…" : "Yes, report"}
                        </button>{" "}
                        <button type="button" disabled={reporting !== null} onClick={() => setConfirming(null)} className="bn-button font-semibold text-[#6B645A] underline underline-offset-2">
                          Cancel
                        </button>
                      </span>
                    ) : (
                      <>
                        {failure && <span role="alert" className="mr-2 text-red-700">{failure}</span>}
                        <button type="button" onClick={() => setConfirming(comment.id)} className="bn-button text-[#6B645A] underline underline-offset-2 hover:text-[#211E19]">
                          {failure ? "Try again" : "Report"}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {loadError && (
        <p role="alert" className="mt-4 text-[13px] text-red-700">
          {loadError}{" "}
          {!loaded && (
            <button type="button" onClick={() => { setLoadError(""); setAttempt((value) => value + 1); }} className="bn-button font-semibold underline underline-offset-2">
              Try again
            </button>
          )}
        </p>
      )}

      {hasMore && (
        <button
          type="button"
          onClick={() => void loadMore()}
          disabled={loadingMore}
          className="bn-button mt-4 rounded-lg border border-black/15 px-5 py-2.5 text-[13px] font-semibold text-[#211E19] transition hover:bg-black/[0.04] disabled:opacity-50"
        >
          {loadingMore ? "Loading…" : "Show more comments"}
        </button>
      )}
    </section>
  );
}
