/*
 * Helpers for the comment section on a Nugget page (components/NuggetComments).
 */

export type NuggetComment = {
  id: number;
  authorName: string;
  body: string;
  adminReply: string | null;
  createdAt: string;
};

export type OwnComment = NuggetComment & { status: string };

export type CommentPage = {
  comments: NuggetComment[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
};

export const COMMENT_MAX_LENGTH = 2000;

/**
 * Approved comments are public, so they are read straight from the API (the
 * member proxy only serves signed-in members and would refuse a visitor).
 */
export const commentsUrl = (apiUrl: string, nuggetId: string, page = 1) =>
  `${apiUrl.replace(/\/+$/, "")}/comments/nugget/${encodeURIComponent(nuggetId)}?page=${page}`;

/** A member's own comments awaiting review: through the member proxy, which carries their session. */
export const ownCommentsPath = (nuggetId: string) => `/api/member/proxy/comments/nugget/${encodeURIComponent(nuggetId)}/mine`;

/**
 * The API sends dates the way the database prints them
 * ("2026-12-31 00:25:38.226535+01"), which Safari cannot read. This turns
 * them into the standard form first. Returns null for anything unreadable.
 */
export function parseCommentDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const standard = String(value)
    .trim()
    .replace(" ", "T")
    // "+01" → "+01:00", "+0130" → "+01:30"
    .replace(/([+-]\d{2})(\d{2})?$/, (_, hours: string, minutes?: string) => `${hours}:${minutes ?? "00"}`);
  const date = new Date(standard);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "31 Dec 2026", or an empty string when the date cannot be read. */
export function commentDateLabel(value: string | null | undefined): string {
  const date = parseCommentDate(value);
  return date ? date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "";
}

/** Is this answer from the API a page of comments? */
export function isCommentPage(value: unknown): value is CommentPage {
  const page = value as CommentPage | null;
  return Boolean(page) && Array.isArray(page!.comments) && typeof page!.total === "number";
}

/**
 * Adds a further page to the comments already shown. A comment approved
 * while the reader was on the page shifts the pages by one, so the same
 * comment can arrive twice; it is kept once.
 */
export function appendComments(shown: NuggetComment[], more: NuggetComment[]): NuggetComment[] {
  const seen = new Set(shown.map((comment) => comment.id));
  return [...shown, ...more.filter((comment) => !seen.has(comment.id))];
}

/** The message to show for a failed request. */
export function commentError(status: number, data: unknown, fallback: string): string {
  if (status === 401) return "Please log in again to continue.";
  if (status === 429) return "You are doing that too quickly. Please wait a minute and try again.";
  const message = (data as { message?: unknown } | null)?.message;
  if (Array.isArray(message)) return message.join(", ");
  return typeof message === "string" && message ? message : fallback;
}
