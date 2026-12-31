import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/site-url";

/*
  /robots.txt. Search engines may read the public pages. The admin panel, the
  site's own /api routes and the pages that only mean something to a signed-in
  member (their workspace, saved items, playlists, notes, payments) are left
  out, as are shared-playlist links, which are private to whoever was sent one.
*/
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/api/",
        "/home",
        "/workspace",
        "/notifications",
        "/recommendations",
        "/payment",
        "/onboarding",
        "/onboarding-complete",
        "/forgot-password",
        "/reset-password",
        "/reset-link-sent",
        "/password-reset-success",
        "/shared-playlist/",
        "/playlist/",
        "/library/account",
        "/library/collections",
        "/library/following",
        "/library/history",
        "/library/personal-notes",
        "/library/playlist",
        "/library/playlist-details",
        "/library/saved-nuggets",
        "/library/nugget-player",
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
