import type { Metadata } from "next";
import type { ReactNode } from "react";

import { getNuggetBySlugFromApi, NuggetAccessError, PremiumRequiredError } from "@/lib/nuggets-api";
import { getServerMemberToken, getServerVisitorHeaders } from "@/lib/server-member-token";

/**
 * The browser tab and shared links carry the Nugget's own title.
 *
 * This asks the API for the Nugget exactly as the page below does, with the same
 * visitor, so the two requests are one: the framework answers the second from the
 * first within a single page load. A Nugget the visitor may not open still has a
 * title to show, because the refusal carries it for the gate.
 */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;

  try {
    const nugget = await getNuggetBySlugFromApi(id, await getServerMemberToken(), await getServerVisitorHeaders());
    if (!nugget) return { title: "Nugget not found" };
    return {
      title: nugget.title,
      ...(nugget.scriptureRef && { description: `${nugget.title}. Business wisdom from ${nugget.scriptureRef}.` }),
    };
  } catch (error) {
    if ((error instanceof PremiumRequiredError || error instanceof NuggetAccessError) && error.teaser?.title) {
      return { title: error.teaser.title };
    }
    return { title: "Nugget" };
  }
}

export default function NuggetLayout({ children }: { children: ReactNode }) {
  return children;
}
