"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { PublicSitePage } from "@/lib/site-pages";

// The header and the footer both show these links. They share one request per
// page load instead of asking for the same list twice.
let sitePagesRequest: Promise<unknown> | undefined;
let sitePagesRequestedAt = 0;
const SITE_PAGES_FRESH_FOR_MS = 5 * 60 * 1000;

function loadSitePages(): Promise<unknown> {
  // Ask again after five minutes, so a page an admin adds shows up without a reload.
  if (Date.now() - sitePagesRequestedAt > SITE_PAGES_FRESH_FOR_MS) sitePagesRequest = undefined;
  if (!sitePagesRequest) sitePagesRequestedAt = Date.now();
  sitePagesRequest ??= fetch("/api/site-pages", { cache: "no-store" })
    .then(async response => response.ok ? response.json() : [])
    .catch(() => {
      // Let the next page load try again; site navigation stays usable meanwhile.
      sitePagesRequest = undefined;
      return [];
    });
  return sitePagesRequest;
}

export default function CustomSitePageLinks({ variant }: { variant: "header" | "footer" }) {
  const [pages, setPages] = useState<PublicSitePage[]>([]);
  const pathname = usePathname();

  useEffect(() => {
    let active = true;
    void loadSitePages().then(data => {
      if (active && Array.isArray(data)) {
        setPages(data.filter((page: PublicSitePage) =>
          page.published && page.showInNavigation && /^\/pages\/[a-z0-9-]+$/.test(page.href)));
      }
    });
    return () => { active = false; };
  }, []);

  if (!pages.length) return null;
  if (variant === "footer") {
    return <>{pages.map(page => <Link key={page.slug} href={page.href} className="transition hover:text-[#E28906]">{page.navLabel || page.title}</Link>)}</>;
  }

  return (
    <details className="group relative">
      <summary className="cursor-pointer list-none whitespace-nowrap py-3 font-bold hover:text-[#E28906] lg:py-0">
        More pages
      </summary>
      <div className="z-50 mt-2 flex flex-col gap-2 rounded-lg border border-[#E28906]/25 bg-[#151611] p-3 shadow-xl lg:absolute lg:right-0 lg:min-w-[210px]">
        {pages.map(page => (
          <Link key={page.slug} href={page.href} aria-current={pathname === page.href ? "page" : undefined}
            className="rounded px-3 py-2 text-[13px] hover:bg-white/10 hover:text-[#E28906]">
            {page.navLabel || page.title}
          </Link>
        ))}
      </div>
    </details>
  );
}
