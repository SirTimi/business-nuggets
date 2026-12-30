"use client";

import { sizedCoverUrl } from "./cover-image";

/**
 * Used by every next/image on the site (see next.config.ts). Cover artwork is
 * requested at the width the browser needs; every other image is left as it is.
 */
export default function imageLoader({ src, width }: { src: string; width: number }): string {
  return sizedCoverUrl(src, width);
}
