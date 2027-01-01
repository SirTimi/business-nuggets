import type { Metadata } from "next";

import { getNuggetBySlugFromApi, NuggetAccessError, PremiumRequiredError } from "@/lib/nuggets-api";
import { clip } from "@/lib/page-metadata";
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
    return describe(nugget, id);
  } catch (error) {
    if ((error instanceof PremiumRequiredError || error instanceof NuggetAccessError) && error.teaser?.title) {
      return describe(error.teaser, id);
    }
    return { title: "Nugget" };
  }
}

// A Nugget carries its opening lines as `keyPrinciple`; the gate's short version calls them `teaser`.
type Described = { title: string; slug?: string | null; scriptureRef?: string | null; keyPrinciple?: string | null; teaser?: string | null };

/**
 * The same for a Nugget the visitor may read and one they may not: the gate is
 * already given the title, the scripture and the opening lines, so a search
 * result or a shared link can say what the Nugget is about without opening it.
 *
 * Every view of a Nugget (reading, audio, musical) names the reading page as
 * its address, so search engines see one page per Nugget and not three.
 */
function describe(nugget: Described, requested: string): Metadata {
  const opening = (nugget.keyPrinciple || nugget.teaser || "").trim();
  const fromScripture = nugget.scriptureRef ? `Business wisdom from ${nugget.scriptureRef}.` : "";
  return {
    title: nugget.title,
    description: clip(opening ? `${fromScripture} ${opening}` : `${nugget.title}. ${fromScripture}`),
    alternates: { canonical: `/nugget/${nugget.slug || requested}` },
  };
}
