"use client";

import cardStyles from "@/app/topic-cards.module.css";
import Image from "next/image";
import Link from "next/link";
import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  useRouter,
  useSearchParams,
} from "next/navigation";

import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Headphones,
} from "lucide-react";

import Navbar from "@/components/navbar";
import Footer from "@/components/Footer";
import PageEyebrow from "@/components/PageEyebrow";


import { slugify } from "@/lib/nuggets";
import { BIBLE_GROUPS } from "@/lib/bible-books";
import { getCollections, type PublicCollection } from "@/lib/collections-api";
import {
  getChallengePage,
  getNuggetPage,
  getNuggetSummary,
  getNuggetsByKeys,
  type ChallengeSummary,
  type NuggetListFilter,
  type NuggetPage,
} from "@/lib/nuggets-api";
import { libraryListFilter, libraryResultContext } from "@/lib/library-filter";
import { isNeighbourPage, libraryPageNumbers } from "@/lib/library-pagination";
import { challengeBlurb, displayTopicName, isTemplateTopicDescription } from "@/lib/topic-display";
import { nextTabIndex } from "@/lib/tab-keys";
import { nuggetHasAudio } from "@/lib/nugget-card";

import { getTopicCatalog, type TopicCatalog } from "@/lib/topics-api";

import type { Nugget } from "@/types/nugget";

const tabs = [
  "All Nuggets",
  "Topics Index",
  "Challenges",
  "Scripture Matrix",
  "Collections",
];

const topicImages: Record<string, string> = {
  "Leadership & Governance":
    "/media-placeholder.svg",

  "Leadership & Teams":
    "/media-placeholder.svg",

  "Money & Stewardship":
    "/media-placeholder.svg",

  "Strategy & Planning":
    "/media-placeholder.svg",

  "Entrepreneurship & Innovation":
    "/media-placeholder.svg",

  "Integrity & Character":
    "/media-placeholder.svg",

  "People & Teams":
    "/media-placeholder.svg",
};

const fallbackTopicImages = [
  "/media-placeholder.svg",
  "/media-placeholder.svg",
  "/media-placeholder.svg",
  "/media-placeholder.svg",
  "/media-placeholder.svg",
  "/media-placeholder.svg",
];

const topicDescriptions: Record<string, string> = {
  "Leadership & Governance":
    "Delegation, accountability and organizational vision.",

  "Leadership & Teams":
    "Leadership, delegation and healthy team structures.",

  "Money & Stewardship":
    "Capital reserves, debt and responsible resource allocation.",

  "Strategy & Planning":
    "Long-term thinking, risk and decisions under pressure.",

  "Entrepreneurship & Innovation":
    "Foundations for building and creating with purpose.",

  "Integrity & Character":
    "Honest transactions, ethical standards and trust.",

  "People & Teams":
    "Relationships, collaboration and conflict resolution.",
};

const challengeDescriptions: Record<
  string,
  {
    subtitle: string;
    kicker?: string;
  }
> = {
  "Starting a Business": {
    kicker: "FOUNDATION PATHWAY",
    subtitle:
      "Foundation, stewardship and launching with wisdom.",
  },

  "Money & Cashflow Problems": {
    kicker: "CURATED BLUEPRINT",
    subtitle:
      "Reserves, debt, diversification and financial stewardship.",
  },

  "Managing Difficult People": {
    kicker: "PEOPLE PATHWAY",
    subtitle:
      "Accountability, dialogue, delegation and relationships.",
  },

  "Strategic Decision Making": {
    kicker: "STRATEGY PATHWAY",
    subtitle:
      "Risk, counsel, planning and wise decision-making.",
  },

  "Scaling & Growth Pressures": {
    kicker: "LEADERSHIP PATHWAY",
    subtitle:
      "Structure, delegation, sustainable growth and scale.",
  },

  "Leadership Burnout": {
    kicker: "LEADERSHIP PATHWAY",
    subtitle:
      "Rest, resilience, delegation and longevity.",
  },
};

const collectionImages: Record<string, string> = {
  "starting-your-business-gods-way":
    "/media-placeholder.svg",

  "capital-stewardship-debt":
    "/media-placeholder.svg",

  "integrity-as-a-premium-brand":
    "/media-placeholder.svg",
};

function LibraryContent() {
  const params = useSearchParams();
  const router = useRouter();

  /*
   * The Library asks the API for what each tab shows: one page of Nuggets,
   * the per-book counts, a page of challenges, a collection's members. It
   * used to download every published Nugget and work all of this out here.
   */
  const [listing, setListing] = useState<NuggetPage | null>(null);
  const [listLoading, setListLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [bookCounts, setBookCounts] = useState<Record<string, number>>({});
  const [challengeList, setChallengeList] = useState<{ items: ChallengeSummary[]; total: number } | null>(null);
  const [challengesLoading, setChallengesLoading] = useState(false);
  const [collectionMembers, setCollectionMembers] = useState<Nugget[] | null>(null);

  const [collections, setCollections] = useState<PublicCollection[]>([]);
  const [collectionsError, setCollectionsError] = useState("");

  const [catalog, setCatalog] = useState<TopicCatalog>({ topics: [], categories: [] });
  const [catalogReady, setCatalogReady] = useState(false);

  const [premiumAccess, setPremiumAccess] = useState(false);
  const upgradeDialog = useRef<HTMLDialogElement>(null);
  // Below the desktop layout the filters sit above the results. Left open, thirty checkboxes
  // pushed the first Nugget most of a screen down, so there they start folded away.
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [clockNow, setClockNow] = useState(0);
  const expiredSessionRefresh = useRef<string | null>(null);
  const [error, setError] = useState("");

  const [bookQuery, setBookQuery] =
    useState("");

  // Library search: title, topic, Scripture reference, book or challenge.
  // /library?q=... opens with the search filled in.
  const urlQuery = params.get("q") ?? "";

  const [nuggetQuery, setNuggetQuery] =
    useState(urlQuery);

  /*
   * The box is typed into freely, but it follows the address bar when the
   * q parameter changes (Back, or a link to /library?q=...).
   */
  const [syncedUrlQuery, setSyncedUrlQuery] =
    useState(urlQuery);

  if (syncedUrlQuery !== urlQuery) {
    setSyncedUrlQuery(urlQuery);
    setNuggetQuery(urlQuery);
  }

  useEffect(() => {
    let mounted = true;

    async function loadLibrary() {
      // Each part loads independently, so a failure in one cannot hide the rest.
      const [taxonomyResult, collectionsResult, summaryResult] = await Promise.all([
        getTopicCatalog().then(value => ({ ok: true as const, value })).catch(error => ({ ok: false as const, error })),
        getCollections().then(value => ({ ok: true as const, value })).catch(error => ({ ok: false as const, error })),
        getNuggetSummary().then(value => ({ ok: true as const, value })).catch(error => ({ ok: false as const, error })),
      ]);

      if (!mounted) return;

      if (taxonomyResult.ok) {
        setCatalog(taxonomyResult.value);
      } else {
        console.error("Could not load topic catalogue:", taxonomyResult.error);
        setCatalog({ topics: [], categories: [] });
      }

      if (collectionsResult.ok) {
        setCollections(collectionsResult.value);
        setCollectionsError("");
      } else {
        console.error("Could not load collections:", collectionsResult.error);
        setCollections([]);
        setCollectionsError("Collections could not be loaded. Please try again later.");
      }

      if (summaryResult.ok) {
        setBookCounts(Object.fromEntries(summaryResult.value.books.map(row => [row.book, row.count])));
      } else {
        console.error("Could not load book counts:", summaryResult.error);
      }

      setCatalogReady(true);
    }

    void loadLibrary();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    setClockNow(Date.now());
    const interval = window.setInterval(() => setClockNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  // Restored history can expire at subscription end while current selections
  // have a different reading deadline. Refresh at the earliest deadline.
  const currentBatchExpiry = (listing?.nuggets ?? []).reduce<string | null>((earliest, nugget) => {
    const expiry = nugget.accessExpiresAt;
    if (!expiry) return earliest;
    return !earliest || Date.parse(expiry) < Date.parse(earliest) ? expiry : earliest;
  }, null);

  useEffect(() => {
    if (!currentBatchExpiry) return;
    const expiryTime = new Date(currentBatchExpiry).getTime();
    if (clockNow < expiryTime || expiredSessionRefresh.current === currentBatchExpiry) return;

    // Load the page again so its cards show the access the member has now.
    expiredSessionRefresh.current = currentBatchExpiry;
    setReloadKey(key => key + 1);
  }, [currentBatchExpiry, clockNow]);

  const requestedTab =
    params.get("tab") ?? "";

  const activeTab = tabs.includes(
    requestedTab,
  )
    ? requestedTab
    : "All Nuggets";

  const selectedCategories = params.getAll("category");

  const selectedTopics =
    params.getAll("topic");

  const selectedSections =
    params.getAll("section");

  const selectedChallenge =
    params.get("challenge") ?? "";

  const selectedBook =
    params.get("book") ?? "";

  const requestedSort =
    params.get("sort") ?? "newest";

  const sort = [
    "newest",
    "oldest",
    "az",
  ].includes(requestedSort)
    ? requestedSort
    : "newest";

  const requestedPage = Number(
    params.get("page") ?? "1",
  );

  const currentPage =
    Number.isInteger(requestedPage) &&
    requestedPage > 0
      ? requestedPage
      : 1;

  function pushParams(
    next: URLSearchParams,
  ) {
    const query = next.toString();

    router.push(
      `/library${query ? `?${query}` : ""}`,
      { scroll: false },
    );
  }

  function updateParam(
    key: string,
    value: string,
    multiple = false,
  ) {
    if (key === "page" && Number(value) > 2 && !premiumAccess) {
      upgradeDialog.current?.showModal();
      return;
    }

    const next = new URLSearchParams(
      params.toString(),
    );

    if (multiple) {
      const current =
        next.getAll(key);

      next.delete(key);

      const updated = current.includes(value)
        ? current.filter(
            (item) => item !== value,
          )
        : [...current, value];

      updated.forEach((item) =>
        next.append(key, item),
      );
    } else if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }

    if (key !== "page") {
      next.delete("page");
    }

    pushParams(next);

    // A new page of results is read from its top. (Filters keep the reader
    // where they are: they are still choosing.)
    if (key === "page") {
      document.getElementById("library-results")?.scrollIntoView({ block: "start" });
    }
  }

  function changeTab(tab: string) {
    const next = new URLSearchParams(
      params.toString(),
    );

    if (tab === "All Nuggets") {
      next.delete("tab");
    } else {
      next.set("tab", tab);
    }

    next.delete("page");

    pushParams(next);
  }

  const bibleSections = BIBLE_GROUPS.map(group => group.name);

  // What the visitor typed, once they pause: one request, not one per key.
  const [searchText, setSearchText] = useState(nuggetQuery);
  useEffect(() => {
    const timer = window.setTimeout(() => setSearchText(nuggetQuery), 300);
    return () => window.clearTimeout(timer);
  }, [nuggetQuery]);

  const ITEMS_PER_PAGE = 12;

  // The address bar's filters as one API request, as text so the effect below
  // only runs when the request really changes. "null" = nothing can match.
  const listFilterKey = JSON.stringify(libraryListFilter({
    query: searchText,
    categories: selectedCategories,
    topics: selectedTopics,
    sections: selectedSections,
    challenge: selectedChallenge,
    book: selectedBook,
    sort,
  }, catalog));

  // A category filter needs the topic list before it can be turned into topics.
  const waitingForCatalog = selectedCategories.length > 0 && !catalogReady;

  useEffect(() => {
    if (waitingForCatalog) return;
    let active = true;

    async function loadPage() {
      const listFilter = JSON.parse(listFilterKey) as NuggetListFilter | null;
      setListLoading(true);
      try {
        if (!listFilter) {
          if (active) { setListing(previous => ({ nuggets: [], total: 0, totalPages: 1, page: 1, premium: previous?.premium ?? false })); setError(""); }
          return;
        }
        let page = await getNuggetPage({ page: currentPage, limit: ITEMS_PER_PAGE, filter: listFilter });
        // An address past the last page shows the last page.
        if (page.nuggets.length === 0 && page.total > 0 && currentPage > page.totalPages) {
          page = await getNuggetPage({ page: page.totalPages, limit: ITEMS_PER_PAGE, filter: listFilter });
        }
        if (!active) return;
        setListing(page);
        setPremiumAccess(page.premium);
        setError("");
      } catch (err) {
        console.error("Failed to load Nuggets:", err);
        if (active) setError("Could not load the Wisdom Archive. Make sure the backend is running.");
      } finally {
        if (active) { setListLoading(false); setLoading(false); }
      }
    }

    void loadPage();
    return () => { active = false; };
  }, [listFilterKey, currentPage, reloadKey, waitingForCatalog]);

  const totalNuggets = listing?.total ?? 0;
  const totalPages = Math.max(1, listing?.totalPages ?? 1);

  const safePage = Math.min(
    currentPage,
    totalPages,
  );

  const pageRequiresPremium = safePage > 2 && !premiumAccess;
  const activeFilterCount = selectedCategories.length + selectedTopics.length + selectedSections.length +
    (selectedChallenge ? 1 : 0) + (selectedBook ? 1 : 0);

  const paginatedNuggets = pageRequiresPremium ? [] : listing?.nuggets ?? [];

  const topicCards = useMemo(() => {
    return catalog.topics.map((topic, index) => ({
      title: displayTopicName(topic.name),
      slug: topic.slug,
      description: (isTemplateTopicDescription(topic.description) ? "" : topic.description) || topicDescriptions[topic.name] || topicDescriptions[displayTopicName(topic.name)] || `Explore published biblical business wisdom on ${displayTopicName(topic.name)}.`,
      count: topic.nuggetCount,
      image: topic.image || topicImages[topic.name] || fallbackTopicImages[index % fallbackTopicImages.length],
    }));
  }, [catalog]);

  // The Challenges tab asks for 24 challenges at a time, most used first.
  const CHALLENGES_PER_PAGE = 24;

  const challengesWanted = activeTab === "Challenges" && challengeList === null;
  useEffect(() => {
    if (!challengesWanted) return;
    let active = true;
    getChallengePage({ offset: 0, limit: CHALLENGES_PER_PAGE })
      .then(page => { if (active) setChallengeList({ total: page.total, items: page.items }); })
      .catch(err => {
        console.error("Could not load challenges:", err);
        if (active) setChallengeList({ items: [], total: 0 });
      });
    return () => { active = false; };
  }, [challengesWanted]);

  async function loadMoreChallenges() {
    const offset = challengeList?.items.length ?? 0;
    setChallengesLoading(true);
    try {
      const page = await getChallengePage({ offset, limit: CHALLENGES_PER_PAGE });
      setChallengeList(previous => ({ total: page.total, items: [...(previous?.items ?? []), ...page.items] }));
    } catch (err) {
      console.error("Could not load more challenges:", err);
    } finally {
      setChallengesLoading(false);
    }
  }

  const challengeCards = (challengeList?.items ?? []).map(item => {
    const copy = challengeDescriptions[item.name];
    return {
      title: item.name,
      slug: item.slug,
      count: item.count,
      kicker: copy?.kicker ?? "CURATED PATHWAY",
      subtitle: copy?.subtitle ?? challengeBlurb(item.name),
      firstTitle: item.firstTitle ?? "",
    };
  });
  const challengeTotal = challengeList?.total ?? 0;
  const visibleChallengeCards = challengeCards;

  const scriptureGroups = useMemo(() => BIBLE_GROUPS.map(group => ({
    title: group.name,
    books: group.books.map(book => {
      const count = bookCounts[book] ?? 0;
      return { title: book, count, description: `${count} published ${count === 1 ? "Nugget" : "Nuggets"} from ${book}.` };
    }),
  })), [bookCounts]);

  const normalizedBookQuery =
    bookQuery.trim().toLowerCase();

  const filteredScriptureGroups =
    scriptureGroups
      .map((group) => ({
        ...group,

        books: group.books.filter(
          (book) =>
            `${group.title} ${book.title} ${book.description}`
              .toLowerCase()
              .includes(
                normalizedBookQuery,
              ),
        ),
      }))
      .filter(
        (group) =>
          group.books.length > 0,
      );

  const proverbsCount = bookCounts["Proverbs"] ?? 0;

  // The Collections tab loads only the Nuggets its collections name.
  const collectionSlugKey = [...new Set(collections.flatMap(collection => collection.nuggetSlugs))].sort().join(",");
  const collectionsWanted = activeTab === "Collections" && collectionSlugKey !== "";
  useEffect(() => {
    if (!collectionsWanted) return;
    let active = true;
    getNuggetsByKeys({ slugs: collectionSlugKey.split(",") })
      .then(nuggets => { if (active) setCollectionMembers(nuggets); })
      .catch(err => { console.error("Could not load collection Nuggets:", err); if (active) setCollectionMembers([]); });
    return () => { active = false; };
  }, [collectionsWanted, collectionSlugKey]);

  const collectionCards =
    useMemo(() => {
      return collections.map(
        (collection) => {
          const members =
            collection.nuggetSlugs
              .map((slug) =>
                (collectionMembers ?? []).find(
                  (nugget) =>
                    nugget.slug === slug,
                ),
              )
              .filter(
                (
                  nugget,
                ): nugget is Nugget =>
                  Boolean(nugget),
              );

          return {
            ...collection,

            members,

            image: collection.image ||
              collectionImages[
                collection.slug
              ] ||
              members[0]?.image ||
              "/media-placeholder.svg",
          };
        },
      );
    }, [collectionMembers, collections]);

  const resultContext = libraryResultContext({
    categories: selectedCategories.map(slug => catalog.categories.find(category => category.slug === slug)?.name || slug),
    topics: selectedTopics.map(displayTopicName),
    sections: selectedSections,
    challenge: selectedChallenge,
    book: selectedBook,
    // The search the results on screen were fetched with, not the one the
    // address arrived with: typing in the box changes the first, not the second.
    query: searchText,
  });

  return (
    <main>
      <dialog ref={upgradeDialog} aria-labelledby="library-upgrade-title"
        className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-32px)] max-w-[520px] overflow-y-auto rounded-xl border border-[#E28906]/40 bg-[#111111] p-6 text-[#FAF9F6] shadow-2xl backdrop:bg-black/75 sm:p-8">
        <LibraryUpgradePrompt onReturn={() => upgradeDialog.current?.close()} dialog />
      </dialog>
      {/* PAGE HEADER */}
      <section className="border-b border-black/10">
        <div className="mx-auto w-[calc(100%-38px)] max-w-[1190px] pt-16 sm:pt-24 lg:w-[calc(100%-64px)]">
          <PageEyebrow>Library</PageEyebrow>
          <h1 className="bn-hero-title mt-[27px] font-serif text-[45px]! leading-tight text-[#211E19]">
            The Wisdom Archive
          </h1>

          <p className="mt-4 max-w-[650px] text-[14px] leading-6 text-[#6D655B]">
            Discover premium biblical
            business strategies. Filter by
            topic, challenge, or scripture
            index.
          </p>

          {/* Announced as a set of tabs, with the open one marked. Tab reaches the open
              tab only; the arrow keys, Home and End move between them, as tabs do elsewhere. */}
          <div role="tablist" aria-label="Library sections" className="mt-9 flex gap-8 overflow-x-auto">
            {tabs.map((tab, index) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={activeTab === tab}
                tabIndex={activeTab === tab ? 0 : -1}
                onKeyDown={(event) => {
                  const next = nextTabIndex(event.key, index, tabs.length);
                  if (next === null) return;
                  event.preventDefault();
                  changeTab(tabs[next]);
                  const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
                  buttons?.[next]?.focus();
                }}
                onClick={() =>
                  changeTab(tab)
                }
                className={`relative shrink-0 pb-4 text-[13px] transition ${
                  activeTab === tab
                    ? "font-medium text-[#E28906]"
                    : "text-[#746B60] hover:text-[#211E19]"
                }`}
              >
                {tab}

                {activeTab === tab && (
                  <span className="absolute bottom-0 left-0 h-[2px] w-full bg-[#E28906]" />
                )}
              </button>
            ))}
          </div>
        </div>
      </section>

      {loading && (
        <StatusPanel>
          Loading the Wisdom Archive...
        </StatusPanel>
      )}

      {!loading && error && (
        <StatusPanel>
          {error}
        </StatusPanel>
      )}

      {!loading &&
        !error &&
        activeTab ===
          "All Nuggets" && (
          <section className="mx-auto max-w-[1280px] px-5 py-10 sm:px-8 lg:px-10">
            <div className="grid gap-10 lg:grid-cols-[220px_minmax(0,1fr)]">
              {/* FILTERS */}
              <aside>
                <button
                  type="button"
                  aria-expanded={filtersOpen}
                  aria-controls="library-filters"
                  onClick={() => setFiltersOpen(open => !open)}
                  className="flex min-h-11 w-full items-center justify-between rounded-md border border-black/20 px-4 text-[14px] font-semibold text-[#211E19] lg:hidden"
                >
                  <span>
                    Filters{activeFilterCount > 0 ? ` (${activeFilterCount} on)` : ""}
                  </span>
                  <ChevronDown size={16} aria-hidden="true" className={filtersOpen ? "rotate-180 transition" : "transition"} />
                </button>

                <div id="library-filters" className={`${filtersOpen ? "mt-6" : "hidden"} lg:mt-0 lg:block`}>
                <FilterGroup
                  title="Business Categories"
                  items={catalog.categories.map(category => ({ label: category.name, value: category.slug, count: category.nuggetCount, topicCount: catalog.topics.filter(topic => topic.categoryId === category.id).length }))}
                  selected={selectedCategories}
                  onToggle={(category) => updateParam("category", category, true)}
                />

                <div className="mt-8">
                  <h2 className="text-[13px] font-bold uppercase tracking-[0.08em] text-[#211E19]">
                    Bible Section
                  </h2>

                  <div className="mt-4 space-y-3">
                    {bibleSections.map(
                      (section) => {
                        const selected =
                          selectedSections.includes(
                            section,
                          );

                        return (
                          <label
                            key={section}
                            className="flex cursor-pointer items-start gap-2 text-[16px] leading-6 text-[#211E19]"
                          >
                            <input
                              type="checkbox"
                              checked={
                                selected
                              }
                              onChange={() =>
                                updateParam(
                                  "section",
                                  section,
                                  true,
                                )
                              }
                              className="sr-only"
                            />

                            <CheckBox
                              selected={
                                selected
                              }
                            />

                            <span>
                              {section}
                            </span>
                          </label>
                        );
                      },
                    )}
                  </div>
                </div>

                {(selectedCategories.length > 0 || selectedTopics.length >
                  0 ||
                  selectedSections.length >
                    0 ||
                  selectedChallenge ||
                  selectedBook) && (
                  <Link
                    href="/library"
                    onClick={() => setNuggetQuery("")}
                    className="mt-7 inline-block text-[13px] font-medium text-[#E28906] hover:text-[#E28906]"
                  >
                    Clear filters
                  </Link>
                )}
                </div>
              </aside>

              {/* RESULTS */}
              <div className="min-w-0">
                <div className="mb-5">
                  <label htmlFor="nugget-search" className="sr-only">
                    Search Nuggets by title, topic or Scripture reference
                  </label>

                  <input
                    id="nugget-search"
                    type="search"
                    value={nuggetQuery}
                    onChange={(event) =>
                      setNuggetQuery(
                        event.target.value,
                      )
                    }
                    placeholder="Search by title, topic or Scripture reference..."
                    className="h-12 w-full rounded-lg border border-[#211E19]/20 bg-white px-4 text-[15px] text-[#211E19] outline-none placeholder:text-[#211E19]/45 focus:border-[#E28906]"
                  />
                </div>

                <div id="library-results" className="mb-6 flex scroll-mt-28 flex-wrap items-center justify-between gap-4">
                  <p className="text-[13px] text-[#211E19]">
                    Showing{" "}
                    <span className="text-[#211E19]">
                      {
                        totalNuggets.toLocaleString()
                      }{" "}
                      {totalNuggets ===
                      1
                        ? "Nugget"
                        : "Nuggets"}
                    </span>{" "}
                    {resultContext}
                  </p>

                  <label className="flex items-center gap-3 text-[13px] text-[#211E19]">
                    Sort by:

                    <select
                      value={sort}
                      onChange={(event) =>
                        updateParam(
                          "sort",
                          event.target
                            .value,
                        )
                      }
                      className="rounded-md border border-black/20 bg-white px-3 py-2.5 text-[13px] text-[#211E19] outline-none"
                    >
                      <option value="newest">
                        Most Recent
                      </option>

                      <option value="oldest">
                        Oldest
                      </option>

                      <option value="az">
                        A–Z
                      </option>
                    </select>
                  </label>
                </div>

                {pageRequiresPremium ? (
                  <LibraryUpgradePrompt onReturn={() => updateParam("page", "2")} />
                ) : paginatedNuggets.length >
                0 ? (
                  <div aria-busy={listLoading} className={`grid gap-5 transition-opacity sm:grid-cols-2 xl:grid-cols-3 ${listLoading ? "opacity-60" : ""}`}>
                    {paginatedNuggets.map((nugget) => (
                      <NuggetCard
                        key={nugget.slug}
                        nugget={nugget}
                        now={clockNow}
                        premiumLocked={nugget.accessReason === "PREMIUM_REQUIRED"}
                        onPremiumRequired={() => upgradeDialog.current?.showModal()}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-black/15 bg-white px-6 py-12 text-center text-[#211E19]">
                    <h2 className="font-serif text-[28px]">
                      No Nuggets found
                    </h2>

                    <p className="mt-3 text-[14px] text-[#211E19]">
                      Try another filter or
                      clear your current
                      selections.
                    </p>

                    <Link
                      href="/library"
                      onClick={() => setNuggetQuery("")}
                      className="bn-button mt-6 inline-flex rounded-lg bg-[#E28906] px-5 py-3 text-[13px] font-semibold text-[#080808]"
                    >
                      Clear filters
                    </Link>
                  </div>
                )}

                {totalPages > 1 && (
                  <div className="mt-8 flex flex-wrap justify-end gap-2">
                    <PageButton
                      label="Previous page"
                      disabled={
                        safePage === 1
                      }
                      onClick={() =>
                        updateParam(
                          "page",
                          String(
                            Math.max(
                              1,
                              safePage -
                                1,
                            ),
                          ),
                        )
                      }
                    >
                      <ChevronLeft
                        size={15}
                      />
                    </PageButton>

                    {libraryPageNumbers(totalPages, safePage).map((item, index) =>
                      item === "ellipsis" ? (
                        <span
                          key={`pagination-ellipsis-${index}`}
                          aria-hidden="true"
                          className="flex h-9 min-w-7 items-center justify-center text-[13px] text-[#211E19]"
                        >
                          …
                        </span>
                      ) : (
                        <button
                          key={item}
                          type="button"
                          aria-label={`Page ${item}${item > 2 && !premiumAccess ? ": Premium required" : ""}`}
                          aria-current={safePage === item ? "page" : undefined}
                          onClick={() => updateParam("page", String(item))}
                          className={`h-9 w-9 items-center justify-center rounded-md border text-[13px] ${
                            // On a phone the strip is first, current and last, so the arrows still fit beside it.
                            isNeighbourPage(item, totalPages, safePage) ? "hidden min-[480px]:flex" : "flex"
                          } ${
                            safePage === item
                              ? "border-[#E28906] bg-[#E28906] font-semibold text-[#080808]"
                              : "border-black/20 text-[#211E19]"
                          }`}
                        >
                          {item}
                        </button>
                      ),
                    )}

                    <PageButton
                      label="Next page"
                      disabled={
                        safePage ===
                        totalPages
                      }
                      onClick={() =>
                        updateParam(
                          "page",
                          String(
                            Math.min(
                              totalPages,
                              safePage +
                                1,
                            ),
                          ),
                        )
                      }
                    >
                      <ChevronRight
                        size={15}
                      />
                    </PageButton>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

      {/* TOPICS INDEX */}
      {!loading &&
        !error &&
        activeTab ===
          "Topics Index" && (
          <ArchivePanel>
            <BackLabel />

            <h2 className="mt-5 font-serif text-[35px]! leading-tight text-[#211E19]">
              Browse by Core Topic
            </h2>

            <p className="mt-2 max-w-2xl text-[14px] leading-6 text-[#211E19]">
              Choose a topic to explore its
              published teachings and
              scripture foundations.
            </p>

            <div role="region" aria-label="Topics Index cards" className={`mt-8 ${cardStyles.grid}`}>
              {topicCards.map(
                (topic) => (
                  <Link
                    key={
                      topic.slug
                    }
                  href={`/topics/${topic.slug}`}
                    className="group relative min-w-0 overflow-hidden rounded-xl border border-white/10"
                  >
                    <Image
                      src={
                        topic.image
                      }
                      alt={
                        topic.title
                      }
                      fill
                      sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                      className="object-cover transition duration-500 group-hover:scale-105"
                    />

                    <div className="absolute inset-0 bg-black/40" />

                    <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/45 to-black/15" />

                    <div className="absolute inset-0 flex flex-col p-5">
                      <div className="flex items-center justify-between text-[#E28906]">
                        <span className="text-xl">
                          ◎
                        </span>

                        <span className="text-[13px] font-medium">
                          {
                            topic.count
                          }{" "}
                          {topic.count ===
                          1
                            ? "Nugget"
                            : "Nuggets"}
                        </span>
                      </div>

                      <div className="mt-auto">
                        <h3 className="bn-topic-card-title line-clamp-2 break-words font-serif">
                          {
                            topic.title
                          }
                        </h3>

                        <p className="mt-2 line-clamp-2 break-words text-[13px] leading-5 text-white/55">
                          {
                            topic.description
                          }
                        </p>

                        <span className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#E28906]">
                          Explore topic

                          <ArrowRight
                            size={
                              13
                            }
                          />
                        </span>
                      </div>
                    </div>
                  </Link>
                ),
              )}
            </div>
          </ArchivePanel>
        )}

      {/* CHALLENGES */}
      {!loading &&
        !error &&
        activeTab ===
          "Challenges" && (
          <ArchivePanel>
            <BackLabel />

            <h2 className="mt-5 font-serif text-[35px]! leading-tight text-[#211E19]">
              I Need Wisdom About...
            </h2>

            <p className="mt-2 max-w-2xl text-[14px] leading-6 text-[#211E19]">
              Start with the challenge in
              front of you. Find a curated
              path from reflection to
              practical application.
            </p>

            <div role="region" aria-label="Challenges Index cards" className={`mt-8 ${cardStyles.grid} ${cardStyles.challenges}`}>
              {visibleChallengeCards.map(
                (item, index) => (
                  <Link
                    key={
                      item.title
                    }
                    href={`/challenges/${item.slug}`}
                    className={`flex min-w-0 flex-col overflow-hidden rounded-xl border bg-[#111111] p-6 transition hover:border-[#E28906]/50 ${
                      index === 1
                        ? "border-[#E28906]/70"
                        : "border-white/10"
                    }`}
                  >
                    <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#E28906]">
                      {
                        item.count
                      }{" "}
                      {item.count ===
                      1
                        ? "NUGGET"
                        : "NUGGETS"}{" "}
                      ·{" "}
                      {
                        item.kicker
                      }
                    </p>

                    <h3 className="bn-topic-card-title mt-4 line-clamp-2 break-words font-serif">
                      {
                        item.title
                      }
                    </h3>

                    <p className="mt-3 line-clamp-2 break-words text-[13px] leading-5 text-white/55">
                      {
                        item.subtitle
                      }
                    </p>

                    {item.firstTitle && (
                      <p className="mt-4 line-clamp-1 text-[13px] leading-5 text-white/40">
                        Begin with:{" "}
                        {item.firstTitle}
                      </p>
                    )}

                    <span className="mt-auto inline-flex items-center gap-1.5 text-[13px] font-medium text-[#E28906]">
                      Explore pathway

                      <ArrowRight
                        size={13}
                      />
                    </span>
                  </Link>
                ),
              )}
            </div>

            {challengeList === null && (
              <p aria-live="polite" className="mt-8 text-center text-[13px] text-[#4F4941]">Loading challenges...</p>
            )}

            {challengeCards.length > 0 && (
              <div className="mt-8 flex flex-col items-center gap-3 text-center">
                <p aria-live="polite" className="text-[13px] text-[#4F4941]">
                  Showing {visibleChallengeCards.length.toLocaleString()} of {challengeTotal.toLocaleString()} challenges
                </p>

                {visibleChallengeCards.length < challengeTotal && (
                  <button
                    type="button"
                    disabled={challengesLoading}
                    onClick={() => void loadMoreChallenges()}
                    className="bn-button inline-flex min-h-11 items-center justify-center rounded-lg border border-[#E28906] px-6 text-[14px] font-semibold text-[#79500A] transition hover:bg-[#E28906] hover:text-[#080808]"
                  >
                    Show more challenges
                  </button>
                )}
              </div>
            )}
          </ArchivePanel>
        )}

      {/* SCRIPTURE MATRIX */}
      {!loading &&
        !error &&
        activeTab ===
          "Scripture Matrix" && (
          <ArchivePanel>
            <BackLabel />

            <h2 className="mt-5 font-serif text-[35px]! leading-tight text-[#211E19]">
              Scripture Index
            </h2>

            <p className="mt-2 max-w-2xl text-[14px] leading-6 text-[#211E19]">
              Read the business teaching
              alongside its biblical
              foundation. Browse by Bible
              section, then book.
            </p>

            <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
              <div className="space-y-5">
                {filteredScriptureGroups.length >
                0 ? (
                  filteredScriptureGroups.map(
                    (group) => (
                      <section
                        key={
                          group.title
                        }
                        className="rounded-xl border border-white/10 bg-[#111111] p-5"
                      >
                        <h3 className="font-serif text-[20px]">
                          {
                            group.title
                          }
                        </h3>

                        <div className="mt-4 space-y-3">
                          {group.books.map(
                            (
                              book,
                            ) => (
                              <Link
                                key={
                                  book.title
                                }
                                href={`/scripture-index/${slugify(
                                  book.title,
                                )}`}
                                className="group flex items-center justify-between gap-5 rounded-lg border border-white/[0.08] bg-[#0B0B0B] px-5 py-4 transition hover:border-[#E28906]/45"
                              >
                                <div className="min-w-0">
                                  <h4 className="font-serif text-[16px]">
                                    {
                                      book.title
                                    }
                                  </h4>

                                  <p className="mt-1 text-[13px] leading-5 text-white/45">
                                    {
                                      book.description
                                    }
                                  </p>
                                </div>

                                <span className="shrink-0 text-[13px] font-medium text-[#E28906]">
                                  Browse
                                  book →
                                </span>
                              </Link>
                            ),
                          )}
                        </div>
                      </section>
                    ),
                  )
                ) : (
                  <div className="rounded-xl border border-white/10 bg-[#111111] p-8 text-center">
                    <p className="text-[14px] text-white/50">
                      No books match
                      “{bookQuery}”.
                    </p>
                  </div>
                )}
              </div>

              <aside className="self-start lg:sticky lg:top-24">
                <h3 className="text-[13px] font-semibold text-[#211E19]">
                  Find a book
                </h3>

                <label
                  htmlFor="book-search"
                  className="sr-only"
                >
                  Search scripture books
                </label>

                <input
                  id="book-search"
                  type="search"
                  value={bookQuery}
                  onChange={(event) =>
                    setBookQuery(
                      event.target.value,
                    )
                  }
                  placeholder="Search scripture books..."
                  className="mt-3 h-11 w-full rounded-lg border border-white/10 bg-[#181818] px-4 text-[13px] text-[#FAF9F6] outline-none placeholder:text-white/30 focus:border-[#E28906]/60"
                />

                <Link
                  href="/scripture-index/proverbs"
                  className="mt-5 block rounded-lg border border-[#E28906]/25 bg-[#E28906]/15 p-5 transition hover:border-[#E28906]/50"
                >
                  <p className="text-[13px] font-semibold text-[#E28906]">
                    Begin with Proverbs
                  </p>

                  <p className="mt-3 text-[13px] leading-5 text-[#211E19]">
                    {proverbsCount}{" "}
                    published{" "}
                    {proverbsCount ===
                    1
                      ? "Nugget"
                      : "Nuggets"}{" "}
                    currently connect
                    Proverbs with
                    marketplace wisdom.
                  </p>
                </Link>

                <div className="mt-4 rounded-lg border border-[#E28906]/20 bg-[#E28906]/10 p-5">
                  <p className="text-[13px] font-semibold text-[#E28906]">
                    Read in context
                  </p>

                  <p className="mt-3 text-[13px] leading-5 text-[#211E19]">
                    Business commentary
                    is an application,
                    not a replacement for
                    reading the passage in
                    its full biblical
                    setting.
                  </p>
                </div>
              </aside>
            </div>
          </ArchivePanel>
        )}

      {/* COLLECTIONS */}
      {!loading &&
        !error &&
        activeTab ===
          "Collections" && (
          <ArchivePanel>
            <BackLabel />

            <h2 className="mt-5 font-serif text-[35px]! leading-tight text-[#211E19]">
              Curated Learning Pathways
            </h2>

            <p className="mt-2 max-w-2xl text-[14px] leading-6 text-[#211E19]">
              Ordered teachings for
              sustained study. Continue a
              pathway or discover a new
              collection.
            </p>

            {collectionCards.length === 0 && <p className="mt-8 rounded-xl border border-black/15 p-6 text-sm text-[#211E19]">{collectionsError || "No collections are available yet. New reading series will appear here when published."}</p>}

            {collectionCards.length >
              0 && (
              <>
                <div className="mt-8 overflow-hidden rounded-xl border border-[#E28906]/65 bg-[#111111] p-5">
                  <div className="grid gap-6 md:grid-cols-[240px_1fr]">
                    <div className="relative min-h-[200px] overflow-hidden rounded-lg">
                      <Image
                        src={
                          collectionCards[0]
                            .image
                        }
                        alt={
                          collectionCards[0]
                            .title
                        }
                        fill
                        sizes="240px"
                        className="object-cover"
                      />
                    </div>

                    <div className="flex flex-col justify-center">
                      <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#E28906]">
                        Featured Pathway
                      </p>

                      <h3 className="bn-collection-card-title mt-3 line-clamp-2 break-words font-serif">
                        {
                          collectionCards[0]
                            .title
                        }
                      </h3>

                      <p className="mt-3 max-w-xl line-clamp-2 break-words text-[14px] leading-6 text-white/50">
                        {
                          collectionCards[0]
                            .description
                        }
                      </p>

                      <p className="mt-5 text-[13px] text-white/55">
                        {
                          collectionCards[0]
                            .members
                            .length
                        }{" "}
                        published{" "}
                        {collectionCards[0]
                          .members
                          .length === 1
                          ? "Nugget"
                          : "Nuggets"}{" "}
                        currently available
                      </p>

                      <Link
                        href={`/collection/${collectionCards[0].slug}`}
                        className="bn-button mt-5 w-fit rounded-md bg-[#E28906] px-5 py-3 text-[13px] font-semibold text-[#080808]"
                      >
                        Explore Collection
                        →
                      </Link>
                    </div>
                  </div>
                </div>

                {collectionCards.length >
                  1 && (
                  <>
                    <h3 className="mt-9 font-serif text-[20px] text-[#211E19]">
                      Explore More
                      Collections
                    </h3>

                    <div className="mt-5 space-y-4">
                      {collectionCards
                        .slice(1)
                        .map(
                          (
                            collection,
                          ) => (
                            <Link
                              key={
                                collection.slug
                              }
                              href={`/collection/${collection.slug}`}
                              className="flex items-center gap-4 rounded-lg border border-white/10 bg-[#111111] p-4 transition hover:border-[#E28906]/40"
                            >
                              <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-md">
                                <Image
                                  src={
                                    collection.image
                                  }
                                  alt={
                                    collection.title
                                  }
                                  fill
                                  sizes="80px"
                                  className="object-cover"
                                />
                              </div>

                              <div className="min-w-0 flex-1">
                                <h4 className="bn-collection-card-title line-clamp-2 break-words font-serif">
                                  {
                                    collection.title
                                  }
                                </h4>

                                <p className="mt-1 line-clamp-2 break-words text-[13px] leading-5 text-white/45">
                                  {
                                    collection.description
                                  }
                                </p>
                              </div>

                              <span className="hidden shrink-0 text-[13px] font-medium text-[#E28906] sm:block">
                                Explore
                                Collection →
                              </span>
                            </Link>
                          ),
                        )}
                    </div>
                  </>
                )}
              </>
            )}
          </ArchivePanel>
        )}
    </main>
  );
}

export default function LibraryPage() {
  return (
    <div className="bn-cream-page flex min-h-screen flex-col bg-[#F5F0E8] text-[#211E19]">
      <Navbar />

      <div className="flex-1 bg-[#F5F0E8]">
        <Suspense
          fallback={
            <StatusPanel>
              Loading the Wisdom Archive...
            </StatusPanel>
          }
        >
          <LibraryContent />
        </Suspense>
      </div>

      <Footer />
    </div>
  );
}

function NuggetCard({
  nugget,
  now,
  premiumLocked = false,
  onPremiumRequired,
}: {
  nugget: Nugget;
  now: number;
  premiumLocked?: boolean;
  onPremiumRequired?: () => void;
}) {
  const batchExpired = Boolean(nugget.accessExpiresAt && new Date(nugget.accessExpiresAt).getTime() <= now);
  // A guest outside the public previews: a free account opens this Nugget (decided by the API).
  const accountRequired = nugget.accessReason === "ACCOUNT_REQUIRED";
  const unavailable = Boolean(nugget.accessLocked && !nugget.accessAvailable && nugget.accessReason !== "PREMIUM_REQUIRED" && !accountRequired && !batchExpired);
  // A paying member keeps what they open for the whole plan, so a per-card clock says nothing
  // the plan's own end date does not; the cards show it only for a free member's monthly batch
  // and in the days after a plan has ended.
  const countdown = nugget.accessExpiresAt && !batchExpired && !nugget.planEndsAt
    ? (() => {
        const seconds = Math.max(0, Math.floor((new Date(nugget.accessExpiresAt!).getTime() - now) / 1000));
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        const remainder = seconds % 60;
        return [hours, minutes, remainder].map(value => String(value).padStart(2, "0")).join(":");
      })()
    : null;
  return (
    <Link
      href={premiumLocked ? "/membership" : accountRequired ? `/register?next=${encodeURIComponent(`/nugget/${nugget.slug}`)}` : `/nugget/${nugget.slug}`}
      aria-disabled={!premiumLocked && unavailable}
      aria-haspopup={premiumLocked ? "dialog" : undefined}
      onClick={event => {
        if (premiumLocked) {
          event.preventDefault();
          onPremiumRequired?.();
        } else if (unavailable) event.preventDefault();
      }}
      className={`group overflow-hidden rounded-xl border border-white/10 bg-[#111111] transition ${unavailable && !premiumLocked ? "cursor-not-allowed opacity-65" : "hover:border-[#E28906]/45"}`}
    >
      <div className="relative h-[165px] overflow-hidden">
        <Image
          src={nugget.image}
          alt={nugget.title}
          fill
          sizes="(min-width: 1280px) 33vw, (min-width: 640px) 50vw, 100vw"
          className="object-cover transition duration-500 group-hover:scale-[1.03]"
        />
      </div>

      <div className="flex min-h-[210px] flex-col p-5">
        <div className="flex items-center justify-between gap-3">
          <span className="min-w-0 flex-1 truncate text-[13px] font-semibold uppercase tracking-[0.05em] text-[#E28906]">
            {displayTopicName(nugget.topic || nugget.tag)}
          </span>

          <NuggetAudioDuration
            src={nugget.nuggetAudioUrl || null}
          />
        </div>

        <h3 className="bn-nugget-card-title mt-3 font-serif">
          {nugget.title}
        </h3>

        <p className="mt-3 text-[13px] italic leading-5 text-white/40">
          {nugget.scriptureRef}
        </p>

        <div className="mt-auto flex items-end justify-between gap-3 pt-5">
          <span className="text-[13px] font-medium text-[#E28906]">
            {premiumLocked || nugget.accessReason === "PREMIUM_REQUIRED"
              ? "Premium required"
              : accountRequired
                ? "Create a free account to open"
              : nugget.accessReason === "SUBSCRIPTION_GRACE"
                ? "Renew your subscription to open new Nuggets"
              : nugget.accessReason === "ACCESS_PERIOD_EXPIRED"
                ? "Previous access period ended · open to start a new batch"
                : nugget.accessLocked
                  ? nugget.accessAvailable
                    ? "Open to start"
                    : "Plan limit reached"
                  : batchExpired
                    ? "Access period ended · open to restart"
                    : countdown
                      ? `${nugget.accessInGrace ? "Reading grace ends in" : "Access ends in"} ${countdown}`
                      : nuggetHasAudio(nugget) ? "Listen & Read" : "Read"}
          </span>

          {premiumLocked ? (
            <span className="rounded border border-[#E28906]/40 bg-[#E28906]/10 px-2 py-1 text-[13px] font-semibold text-[#E28906]">PREMIUM</span>
          ) : accountRequired ? (
            <span className="rounded border border-[#E28906]/40 bg-[#E28906]/10 px-2 py-1 text-[13px] font-semibold text-[#E28906]">FREE ACCOUNT</span>
          ) : nugget.accessLocked || batchExpired ? (
            <span className="rounded border border-white/15 bg-white/[0.04] px-2 py-1 text-[13px] font-semibold text-white/45">
              {batchExpired ? "EXPIRED" : nugget.accessAvailable ? "UNOPENED" : "LOCKED"}
            </span>
          ) : nugget.isGold ? (
            <span className="rounded border border-[#E28906]/40 bg-[#E28906]/10 px-2 py-1 text-[13px] font-semibold text-[#E28906]">
              GOLD
            </span>
          ) : (
            <Circle
              size={15}
              strokeWidth={1.3}
              className="text-white/25"
            />
          )}
        </div>
      </div>
    </Link>
  );
}

function NuggetAudioDuration({
  src,
}: {
  src: string | null;
}) {
  const [minutes, setMinutes] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setMinutes(null);
    setFailed(false);
    if (!src) {
      setFailed(true);
      return;
    }

    let active = true;
    const audio = new Audio();
    audio.preload = "metadata";

    const handleMetadata = () => {
      if (!active) return;
      const seconds = audio.duration;
      if (Number.isFinite(seconds) && seconds > 0) {
        setMinutes(Math.ceil(seconds / 60));
        setFailed(false);
      } else {
        setFailed(true);
      }
    };
    const handleError = () => {
      if (active) setFailed(true);
    };

    audio.addEventListener("loadedmetadata", handleMetadata);
    audio.addEventListener("error", handleError);
    audio.src = src;
    audio.load();

    return () => {
      active = false;
      audio.removeEventListener("loadedmetadata", handleMetadata);
      audio.removeEventListener("error", handleError);
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    };
  }, [src]);

  // No narration, no label. (Every card used to carry a "No audio" pill.)
  if (!src) return null;

  return (
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-white/15 bg-white/5 px-2 py-1 text-[13px] text-white/60">
      <Headphones size={13} className="shrink-0" />
      {minutes !== null ? `Audio · ${minutes} min` : failed ? "Audio · —" : "Audio · …"}
    </span>
  );
}

function ArchivePanel({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <section className="mx-auto max-w-[1280px] px-5 py-10 sm:px-8 lg:px-10">
      {children}
    </section>
  );
}

function BackLabel() {
  return (
    <Link
      href="/library"
      className="text-[13px] font-medium text-[#E28906] transition hover:text-[#E28906]"
    >
      ← All Nuggets
    </Link>
  );
}

function CheckBox({
  selected,
}: {
  selected: boolean;
}) {
  return (
    <span
      className={`mt-[2px] flex h-[14px] w-[14px] shrink-0 items-center justify-center border ${
        selected
          ? "border-[#E28906] bg-[#E28906]"
          : "border-[#E28906]/70"
      }`}
    >
      {selected && (
        <span className="h-1.5 w-1.5 bg-[#080808]" />
      )}
    </span>
  );
}

function FilterGroup({
  title,
  items,
  selected,
  onToggle,
}: {
  title: string;

  items: {
    label: string;
    value?: string;
    count: number;
    topicCount: number;
  }[];

  selected: string[];

  onToggle: (value: string) => void;
}) {
  return (
    <div>
      <h2 className="text-[13px] font-bold uppercase tracking-[0.08em] text-[#211E19]">
        {title}
      </h2>

      <div role="region" aria-label={`${title} filters`} className="mt-4 space-y-3">
        {items.length === 0 && <p className="text-[13px] text-[#211E19]">No categories available yet.</p>}
        {items.map((item) => {
          const checked =
            selected.includes(
              item.value ?? item.label,
            );

          return (
            <label
              key={item.label}
              className="flex cursor-pointer items-center gap-2 text-[16px] leading-6 text-[#211E19]"
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() =>
                  onToggle(item.value ?? item.label)
                }
                className="sr-only"
              />

              <CheckBox
                selected={checked}
              />

              <span>
                {item.label} (
                {item.topicCount} {item.topicCount === 1 ? "topic" : "topics"} · {item.count} {item.count === 1 ? "Nugget" : "Nuggets"})
              </span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

function LibraryUpgradePrompt({ onReturn, dialog = false }: {
  onReturn: () => void;
  dialog?: boolean;
}) {
  return (
    <section className={dialog ? "text-center" : "rounded-xl border border-[#E28906]/35 bg-[#111111] px-6 py-10 text-center"}>
      <h2 id={dialog ? "library-upgrade-title" : undefined} className="font-serif text-[28px] text-[#FAF9F6]">
        Unlock more Nuggets
      </h2>
      <p className="mt-4 text-[15px] leading-7 text-white/60">
        This part of the Library is for paid members. A paid plan gives you a monthly allowance of Nuggets to open, each with its full teaching.
      </p>
      <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
        <Link href="/membership" className="bn-button rounded-lg bg-[#E28906] px-5 py-3 text-[13px] font-semibold text-[#080808] transition hover:bg-[#E28906]">
          See plans
        </Link>
        <button type="button" autoFocus={dialog} onClick={onReturn} className="bn-button rounded-lg border border-white/15 px-5 py-3 text-[13px] text-white/70 transition hover:border-[#E28906] hover:text-[#E28906]">
          {dialog ? "Keep browsing" : "Back to page 2"}
        </button>
      </div>
    </section>
  );
}

function PageButton({
  label,
  children,
  onClick,
  disabled = false,
}: {
  label: string;
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={label}
      onClick={onClick}
      className="flex h-9 w-9 items-center justify-center rounded-md border border-black/20 text-[#211E19] transition hover:border-[#E28906]/40 hover:text-[#211E19] disabled:cursor-not-allowed disabled:opacity-30"
    >
      {children}
    </button>
  );
}

function StatusPanel({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-8 lg:px-10">
      <div className="rounded-xl border border-white/10 bg-[#111111] p-8 text-center text-[14px] text-white/55">
        {children}
      </div>
    </div>
  );
}