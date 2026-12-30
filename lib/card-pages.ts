/*
 * Cards are drawn a page at a time. A book or topic with hundreds of Nuggets
 * used to draw every card at once, which made the page slow to open.
 */

export const CARDS_PER_PAGE = 24;

/** The slice of cards for a page. A page number that is missing, not a number or past the end is pulled into range. */
export function cardPage<T>(items: readonly T[], requested: string | string[] | undefined, size = CARDS_PER_PAGE) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const asked = Number.parseInt(typeof requested === "string" ? requested : "1", 10);
  const page = Math.min(Math.max(Number.isInteger(asked) ? asked : 1, 1), pages);
  return { items: items.slice((page - 1) * size, page * size), page, pages };
}

/** The address of a page of cards: the same path and other parameters, with `page` set (left out for page one). */
export function cardPageHref(path: string, page: number, keep: Record<string, string | undefined> = {}, anchor = "") {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(keep)) if (value) query.set(name, value);
  if (page > 1) query.set("page", String(page));
  const text = query.toString();
  return `${path}${text ? `?${text}` : ""}${anchor ? `#${anchor}` : ""}`;
}
