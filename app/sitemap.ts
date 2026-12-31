import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/site-url";

/*
  /sitemap.xml: the public pages a visitor can open without an account.
  Individual Nuggets are not listed: most of each one is for members, and a
  visitor may open only a few.
*/
const PAGES: Array<{ path: string; priority: number; changeFrequency: "daily" | "weekly" | "monthly" | "yearly" }> = [
  { path: "/", priority: 1, changeFrequency: "daily" },
  { path: "/library", priority: 0.9, changeFrequency: "daily" },
  { path: "/membership", priority: 0.8, changeFrequency: "monthly" },
  { path: "/philosophy", priority: 0.7, changeFrequency: "monthly" },
  { path: "/kingdom-principles", priority: 0.6, changeFrequency: "monthly" },
  { path: "/authors", priority: 0.5, changeFrequency: "monthly" },
  { path: "/musicals", priority: 0.5, changeFrequency: "weekly" },
  { path: "/faqs", priority: 0.5, changeFrequency: "monthly" },
  { path: "/contact", priority: 0.5, changeFrequency: "yearly" },
  { path: "/register", priority: 0.4, changeFrequency: "yearly" },
  { path: "/login", priority: 0.3, changeFrequency: "yearly" },
  { path: "/privacy-policy", priority: 0.2, changeFrequency: "yearly" },
  { path: "/terms-of-use", priority: 0.2, changeFrequency: "yearly" },
];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map((page) => ({
    url: `${SITE_URL}${page.path === "/" ? "" : page.path}`,
    changeFrequency: page.changeFrequency,
    priority: page.priority,
  }));
}
