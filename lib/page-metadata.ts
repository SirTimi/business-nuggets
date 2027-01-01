import type { Metadata } from "next";

/**
 * What a public page tells search engines and link previews about itself:
 * its name, one or two sentences on what is there, and its one true address.
 *
 * The address matters because the same page can be reached with tracking or
 * filter words after a "?"; naming one address keeps search engines from
 * treating those as separate, competing pages.
 *
 * The share-card name, text and picture are not set here. The root layout sets
 * the picture and site name once, and the framework fills the card's name and
 * text from `title` and `description`. Setting `openGraph` on a page would
 * replace the root's whole card, picture included.
 */
export function pageMetadata(title: string, description: string, path: string): Metadata {
  return { title, description: clip(description), alternates: { canonical: path } };
}

/** Search results cut descriptions at about 160 characters; end on a whole word. */
export function clip(text: string, limit = 160): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= limit) return flat;
  const cut = flat.slice(0, limit - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > limit * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s.,;:!?-]+$/, "")}…`;
}
