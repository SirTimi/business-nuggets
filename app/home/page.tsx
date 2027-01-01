import { displayTopicName } from "@/lib/topic-display";
import Link from "next/link";

import AuthRouteGuard from "@/components/AuthRouteGuard";
import ContentImage from "@/components/ContentImage";
import Footer from "@/components/Footer";
import Navbar from "@/components/navbar";
import NuggetCard from "@/components/NuggetCard";

import { API_URL } from "@/lib/api";
import { getNuggetsForRecords, getRecommendedNuggets } from "@/lib/nuggets-api";
import { getServerMemberToken, getServerVisitorHeaders } from "@/lib/server-member-token";

import type { Nugget } from "@/types/nugget";

import styles from "./home-typography.module.css";

export const metadata = { title: "My Workspace" };

type HistoryItem = {
  nuggetId: string;
  progress?: number;
  lastOpenedAt?: string;
};

function authHeaders(token: string | null) {
  return token
    ? {
        Authorization: `Bearer ${token}`,
      }
    : undefined;
}

async function loadMemberHistory(token: string | null): Promise<HistoryItem[]> {
  if (!token) return [];

  // Include the visitor's signed IP so this call counts against the member, not this server.
  const headers = { ...(await getServerVisitorHeaders()), ...authHeaders(token) };

  try {
    const response = await fetch(`${API_URL}/history`, { headers, cache: "no-store" });
    const data = response.ok ? await response.json().catch(() => []) : [];
    return Array.isArray(data)
      ? data.filter((item): item is HistoryItem => Boolean(item) && typeof item.nuggetId === "string")
      : [];
  } catch (error) {
    console.error("Could not load member history:", error);
    return [];
  }
}

function getContinueListening(
  nuggets: Nugget[],
  history: HistoryItem[],
) {
  const byId = new Map(nuggets.map((nugget) => [nugget.id, nugget]));

  return [...history]
    .sort((a, b) => {
      const aTime = a.lastOpenedAt ? new Date(a.lastOpenedAt).getTime() : 0;
      const bTime = b.lastOpenedAt ? new Date(b.lastOpenedAt).getTime() : 0;
      return bTime - aTime;
    })
    .map((item) => ({
      history: item,
      nugget: byId.get(item.nuggetId),
    }))
    .filter(
      (
        item,
      ): item is {
        history: HistoryItem;
        nugget: Nugget;
      } => Boolean(item.nugget),
    )
    .slice(0, 2);
}

export default async function HomePage() {
  const token = await getServerMemberToken();

  const visitorHeaders = await getServerVisitorHeaders();

  const history = await loadMemberHistory(token);

  // The API ranks the recommendations and sends four; the Nuggets behind the
  // member's recent history are asked for by id. This page used to download
  // every published Nugget to work both out.
  const recentHistoryIds = [...history]
    .sort((a, b) => (b.lastOpenedAt ? Date.parse(b.lastOpenedAt) : 0) - (a.lastOpenedAt ? Date.parse(a.lastOpenedAt) : 0))
    .slice(0, 24)
    .map((item) => item.nuggetId);

  const [recommendations, historyNuggets] = await Promise.all([
    getRecommendedNuggets(4, token, visitorHeaders).catch((error) => {
      console.error("Could not load member home recommendations:", error);
      return [] as Nugget[];
    }),
    getNuggetsForRecords(recentHistoryIds, token, visitorHeaders).catch((error) => {
      console.error("Could not load member home history Nuggets:", error);
      return [] as Nugget[];
    }),
  ]);

  const continueListening = getContinueListening(historyNuggets, history);

  return (
    <AuthRouteGuard type="protected">
      <div
        className={`${styles.home} flex min-h-screen flex-col bn-cream-page bg-[#F5F0E8] text-[#211E19]`}
      >
        <Navbar />

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-5 py-10 sm:px-8 lg:px-10 lg:py-12">
          <section>
            <h1 className="bn-hero-title font-serif text-[45px] leading-tight">
              Your wisdom workspace
            </h1>

            <p className="mt-3 max-w-[700px] text-white/50">
              Continue learning and discover Business Nuggets shaped by your onboarding choices.
            </p>
          </section>

          <section className="mt-10">
            <h2 className="font-serif text-[20px]">
              Continue Listening
            </h2>

            {continueListening.length > 0 ? (
              <div className="mt-5 grid gap-4 lg:grid-cols-2">
                {continueListening.map(({ history: item, nugget }) => {
                  const progress =
                    typeof item.progress === "number" &&
                    item.progress > 0 &&
                    item.progress <= 100
                      ? item.progress
                      : 0;

                  return (
                    <Link
                      key={nugget.id}
                      href={`/nugget/${nugget.slug}`}
                      className="group flex min-h-[112px] items-center gap-4 rounded-xl border border-white/10 bg-[#111111] p-4 transition hover:border-[#E28906]/40"
                    >
                      <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-md bg-[#181818]">
                        <ContentImage src={nugget.image} alt={nugget.title} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-[#E28906]">
                          {displayTopicName(nugget.tag || nugget.topic || "Business Nugget")}
                        </p>

                        <h3 className="bn-nugget-card-title mt-1 font-serif text-white/90">
                          {nugget.title}
                        </h3>

                        <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full bg-[#E28906]"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      </div>

                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#E28906] font-semibold text-[#080808] transition group-hover:bg-[#E28906]">
                        →
                      </span>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="mt-5 rounded-xl border border-white/10 bg-[#111111] p-5">
                <p className="text-white/45">
                  Your recent listening activity will appear here as you use the audio library.
                </p>

                <Link
                  href="/library"
                  className="bn-button mt-4 inline-flex min-h-11 items-center font-medium text-[#E28906] transition hover:text-[#E28906]"
                >
                  Browse Nuggets to read →
                </Link>
              </div>
            )}
          </section>

          <section className="mt-12">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="font-serif text-[20px]">
                  Recommended for Your Business Profile
                </h2>

                <p className="mt-2 text-white/40">
                  Tailored from the same saved onboarding choices used by your Recommendation Guide.
                </p>
              </div>

              <Link
                href="/recommendations"
                className="shrink-0 font-medium text-[#E28906] transition hover:text-[#E28906]"
              >
                More Recommendations →
              </Link>
            </div>

            {recommendations.length > 0 ? (
              <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                {recommendations.map((nugget) => (
                  <NuggetCard
                    key={nugget.slug}
                    nugget={nugget}
                  />
                ))}
              </div>
            ) : (
              <p className="mt-6 rounded-xl border border-white/10 bg-[#111111] p-6 text-white/45">
                No published Nuggets are available yet.
              </p>
            )}
          </section>
        </main>

        <Footer />
      </div>
    </AuthRouteGuard>
  );
}
