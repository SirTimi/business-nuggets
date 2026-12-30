/**
 * Sizes for cover artwork.
 *
 * Covers are uploaded at 1,376 x 768 px and used to be sent at that size to
 * every card, even one drawn 396 px wide. The cover address now accepts a
 * width (`/api/r2-image?key=...&w=640`) and the image is scaled down on the
 * server to the nearest size in this list.
 */
export const COVER_WIDTHS = [96, 256, 384, 640, 828, 1080] as const;

/** Above this width a cover is sent as uploaded. */
export const COVER_MAX_RESIZED_WIDTH = COVER_WIDTHS[COVER_WIDTHS.length - 1];

const COVER_PATH = "/api/r2-image?";

/**
 * The size to produce for a requested width: the smallest allowed size that
 * is at least as wide. Returns null when the original should be sent as is
 * (no width asked, a width that is not a positive whole number, or a width
 * larger than the largest size).
 */
export function coverWidthFor(requested: string | null | undefined): number | null {
  if (!requested || !/^\d{1,5}$/.test(requested)) return null;
  const width = Number(requested);
  if (width < 1 || width > COVER_MAX_RESIZED_WIDTH) return null;
  return COVER_WIDTHS.find((allowed) => allowed >= width) ?? null;
}

/**
 * Adds the width to a cover address. Any other image address (files in
 * /public, images on other hosts, data: addresses) is returned unchanged.
 */
export function sizedCoverUrl(src: string, width: number): string {
  if (!src.startsWith(COVER_PATH) || /[?&]w=/.test(src)) return src;
  return `${src}&w=${Math.max(1, Math.round(width))}`;
}
