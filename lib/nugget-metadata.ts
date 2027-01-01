import type { Metadata } from "next";

import { getNuggetBySlugFromApi, NuggetAccessError, PremiumRequiredError } from "@/lib/nuggets-api";
import { getServerMemberToken, getServerVisitorHeaders } from "@/lib/server-member-token";

/**
 * The browser tab and shared links carry the Nugget's own title.
 *
 * ONLY call this from a page that asks the API for the Nugget anyway, and under
 * the same conditions. Asking is not free: it opens the Nugget for the visitor
 * and, for a free member, spends one of the month's selections. Called with the
 * same visitor as the page, the two requests are one (the framework answers the
 * second from the first), so a page that already asks pays nothing extra. A page
 * that shows a gate WITHOUT asking must not call this; the Reader is one.
 *
 * A Nugget the visitor may not open still has a title to show, because the
 * refusal carries it for the gate.
 */
export async function nuggetMetadata(id: string): Promise<Metadata> {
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
