import BrandMark from "@/components/BrandMark";
import type { Metadata } from "next";
import Link from "next/link";

import VisitorOnly from "@/components/VisitorOnly";
import VisitorHomeHeader from "@/components/VisitorHomeHeader";
import VisitorNuggetCounter from "@/components/VisitorNuggetCounter";
import VisitorHomeLibrary from "@/components/VisitorHomeLibrary";
import PageEyebrow from "@/components/PageEyebrow";
import { getVisitorHomeNuggets } from "@/lib/nuggets-api";
import { nuggetCardLock } from "@/lib/nugget-card";
import type { Nugget } from "@/types/nugget";
import { SITE_URL } from "@/lib/site-url";
import styles from "./visitor-home.module.css";

const sampleNuggets = [
  {
    slug: "integrity-is-a-leadership-advantage",
    number: 1,
    title: "Integrity Is a Leadership Advantage",
    topic: "Leadership & Integrity",
    tag: "leadership",
    scriptureRef: "PROVERBS 11:3",
    keyPrinciple:
      "Trust is an asset no balance sheet can fully capture. Consider how honest decisions shape sustainable influence.",
    marketplaceApplication: "",
  },
  {
    slug: "count-the-cost-before-you-build",
    number: 2,
    title: "Count the Cost Before You Build",
    topic: "Stewardship & Finance",
    tag: "finance",
    scriptureRef: "LUKE 14:28",
    keyPrinciple:
      "A compelling vision deserves a practical plan. Learn the value of preparing responsibly before committing resources.",
    marketplaceApplication: "",
  },
  {
    slug: "the-quiet-power-of-diligent-planning",
    number: 3,
    title: "The Quiet Power of Diligent Planning",
    topic: "Vision & Execution",
    tag: "strategy",
    scriptureRef: "PROVERBS 21:5",
    keyPrinciple:
      "Consistency, clarity and deliberate action often matter more than dramatic moves in building lasting enterprises.",
    marketplaceApplication: "",
  },
  {
    slug: "listen-before-you-lead",
    number: 4,
    title: "Listen Before You Lead",
    topic: "People & Leadership",
    tag: "leadership",
    scriptureRef: "JAMES 1:19",
    keyPrinciple:
      "Sound judgment starts with attention. Listening well is a disciplined leadership practice.",
    marketplaceApplication: "",
  },
  {
    slug: "build-with-patient-consistency",
    number: 5,
    title: "Build With Patient Consistency",
    topic: "Enterprise & Growth",
    tag: "growth",
    scriptureRef: "ECCLESIASTES 11:6",
    keyPrinciple:
      "Faithfulness in daily action invites a long-term perspective on effort, opportunity and uncertainty.",
    marketplaceApplication: "",
  },
  {
    slug: "understand-the-weight-of-debt",
    number: 6,
    title: "Understand the Weight of Debt",
    topic: "Finance & Responsibility",
    tag: "finance",
    scriptureRef: "PROVERBS 22:7",
    keyPrinciple:
      "Borrowing decisions carry responsibilities. Consider the cost of leverage and the importance of financial resilience.",
    marketplaceApplication: "",
  },
  {
    slug: "serve-your-customers-well",
    number: 7,
    title: "Serve Your Customers Well",
    topic: "Service & Character",
    tag: "character",
    scriptureRef: "MARK 10:45",
    keyPrinciple: "Approach leadership and customer relationships with a willingness to serve and a commitment to doing good work.",
    marketplaceApplication: "",
  },
  {
    slug: "seek-wise-counsel",
    number: 8,
    title: "Seek Wise Counsel",
    topic: "Strategy & Decisions",
    tag: "strategy",
    scriptureRef: "PROVERBS 15:22",
    keyPrinciple: "Invite thoughtful advice before making important decisions. Wise counsel can reveal gaps and strengthen a plan.",
    marketplaceApplication: "",
  },
  {
    slug: "be-faithful-in-small-things",
    number: 9,
    title: "Be Faithful in Small Things",
    topic: "Stewardship & Growth",
    tag: "growth",
    scriptureRef: "LUKE 16:10",
    keyPrinciple: "Care for the responsibilities already in your hands. Trust grows through consistent attention to everyday commitments.",
    marketplaceApplication: "",
  },
];

// Every visitor sees the same homepage, so it is built once and reused for five
// minutes instead of being rebuilt, with a call to the API, on every visit.
export const revalidate = 300;

// The default title and description come from the root layout; this names the homepage's one address.
export const metadata: Metadata = { alternates: { canonical: "/" } };

/*
  Who publishes the site and how to search it, in the form search engines read.
  It is data, not a program: the browser does not run it.
*/
const siteDescription = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "Business Nuggets",
      alternateName: "Business Nuggets from the Bible",
      url: SITE_URL,
      logo: `${SITE_URL}/images/business-nuggets-logo.webp`,
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: "Business Nuggets",
      url: SITE_URL,
      publisher: { "@id": `${SITE_URL}/#organization` },
      potentialAction: {
        "@type": "SearchAction",
        target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/library?q={search_term_string}` },
        "query-input": "required name=search_term_string",
      },
    },
  ],
};

export default async function HomePage() {
  let nuggets: Nugget[] = [];
  let totalCount: number | null = null;

  // The build must never hang on the API: two attempts of fifteen seconds at
  // most, then the sample cards. (Next.js abandons a page that takes over a
  // minute to build.) The running site keeps its last good copy instead.
  const building = process.env.NEXT_PHASE === "phase-production-build";

  try {
    // Nine cards and the published total, in one small request.
    const home = await getVisitorHomeNuggets(undefined, 9, {
      reuseForSeconds: 300,
      timeoutMs: building ? 15000 : 10000,
      attempts: building ? 2 : 3,
    });
    nuggets = home.nuggets as Nugget[];
    totalCount = home.total;
  } catch (error) {
    // While the site is running, failing here keeps the last good copy of the
    // page on screen until the API answers again. Only the build, which may
    // run without the API, falls back to the sample cards below.
    if (!building) throw error;
    console.error("Failed to load visitor homepage Nuggets:", error);
  }

  // The Nuggets a visitor can actually open lead the grid, so the first
  // "Read insight" links never dead-end on a gate. Locked cards say so.
  const openFirst = [
    ...nuggets.filter((nugget) => nuggetCardLock(nugget) === "open"),
    ...nuggets.filter((nugget) => nuggetCardLock(nugget) !== "open"),
  ];

  const homeNuggets =
    nuggets.length > 0
      ? openFirst.slice(0, 9).map((nugget) => ({
          slug: nugget.slug,
          number: nugget.number,
          title: nugget.title,
          topic: nugget.topic,
          tag: nugget.tag,
          scriptureRef: nugget.scriptureRef,
          keyPrinciple: nugget.keyPrinciple,
          marketplaceApplication: nugget.marketplaceApplication,
          lock: nuggetCardLock(nugget),
        }))
      : sampleNuggets;

  const year = new Date().getFullYear();

  return (
    <VisitorOnly>
      <div
        className={`visitor-home ${styles.page}`}
      >
        <script
          type="application/ld+json"
          // Fixed text written above, never a visitor's words. "<" is escaped so nothing in it can close the tag.
          dangerouslySetInnerHTML={{ __html: JSON.stringify(siteDescription).replace(/</g, "\\u003c") }}
        />
        <VisitorHomeHeader />

        <main>
          <section className={styles.hero} id="home">
            <div className={`${styles.container} ${styles.heroInner}`}>
              <div>
                <PageEyebrow>Faith. Wisdom. Enterprise.</PageEyebrow>

                <h1 className="bn-hero-title">
                  Ancient Wisdom.
                  <br />
                  <span>Extraordinary</span>
                  <br />
                  Business Insight.
                </h1>

                <p>
                  Discover timeless principles from Scripture to help you lead
                  with integrity, make wiser decisions, and build a business
                  rooted in purpose.
                </p>

                <div className={styles.actions}>
                  <Link href="/library" className={`bn-button ${styles.btn}`}>
                    Explore The Nuggets <span>↗</span>
                  </Link>
                  <Link href="/philosophy" className={`bn-button ${styles.btn} ${styles.btnOutline}`}>
                    More About Us <span>↗</span>
                  </Link>
                </div>

                <div className={styles.micro}>
                  <b>Scripture-rooted</b>
                  <i />
                  Practical insights
                  <i />
                  Everyday leadership
                </div>
              </div>

              <aside className={styles.verseCard}>
                <small>A SCRIPTURE TO LEAD BY</small>
                <div className={styles.quote}>
                  “Commit thy works unto the LORD, and thy thoughts shall be
                  established.”
                </div>
                <div className={styles.scripture}>PROVERBS 16:3 · KJV</div>
              </aside>
            </div>
          </section>

          <div className={styles.stats}>
            <div className={`${styles.container} ${styles.statsInner}`}>
              <div className={styles.stat}>
                <strong>Faith &amp; Enterprise</strong>
                <span>Where principles meet practice</span>
              </div>
              <div className={styles.stat}>
                <strong>Biblical Perspective</strong>
                <span>Rooted in timeless Scripture</span>
              </div>
              <div className={styles.stat}>
                <strong>Purposeful Growth</strong>
                <span>For leaders and entrepreneurs</span>
              </div>
            </div>
          </div>

          <section className={`${styles.section} ${styles.light}`} id="library">
            <div className={styles.container}>
              <div className={styles.sectiontop}>
                <div>
                  <div className={styles.kicker}>The wisdom library</div>
                  <h2>
                    Find insight for every
                    <br />
                    business decision.
                  </h2>
                </div>

                <div className={styles.introColumn}>
                  <VisitorNuggetCounter totalCount={totalCount} />
                  <p className={styles.intro}>
                    Explore thoughtful, practical reflections on leadership,
                    stewardship, diligence, money, vision and the demands of the
                    marketplace.
                  </p>
                </div>
              </div>

              <div id="discover">
                <VisitorHomeLibrary nuggets={homeNuggets} />
              </div>

              {nuggets.length === 0 && (
                <p className={styles.previewNote}>
                  Preview content: sample nuggets shown for design demonstration.
                  Connect to your published library for production.
                </p>
              )}
            </div>
          </section>

          <section className={styles.section} id="approach">
            <div className={`${styles.container} ${styles.features}`}>
              <div
                className={styles.photo}
                role="img"
                aria-label="Contemporary professional workspace"
              >
                <div />
              </div>

              <div>
                <div className={styles.kicker}>The philosophy behind the platform</div>
                <h2>
                  Build with conviction.
                  <br />
                  Lead with wisdom.
                </h2>
                <p>
                  Business Nuggets from the Bible brings the enduring wisdom of
                  Scripture into the real decisions entrepreneurs, professionals
                  and leaders face every day.
                </p>
                <ul>
                  <li>Understand the biblical principle in context</li>
                  <li>Translate wisdom into ethical business practice</li>
                  <li>Reflect, apply and grow with intention</li>
                </ul>
                <Link href="/library?tab=Topics%20Index" className={`bn-button ${styles.btn}`}>
                  Begin Your Discovery ↗
                </Link>
              </div>
            </div>
          </section>

          <section className={styles.banner}>
            <div className={`${styles.container} ${styles.bannerInner}`}>
              <div>
                <h2>Better decisions begin with wisdom.</h2>
                <p>
                  Explore timeless biblical insight for today&apos;s changing
                  marketplace.
                </p>
              </div>
              <Link href="/library?tab=Challenges" className={`bn-button ${styles.btn}`}>
                Explore The Library ↗
              </Link>
            </div>
          </section>
        </main>

        <footer className={styles.footer}>
          <div className={styles.container}>
            <div className={styles.footerInner}>
              <div>
                <Link href="/" className={styles.brand} aria-label="Business Nuggets home">
                  <BrandMark />
                </Link>
                <p>Biblical principles. Practical wisdom. Purposeful enterprise.</p>
              </div>

              <nav className={styles.footerLinks} aria-label="Footer navigation">
                <Link href="/">Home</Link>
                <Link href="/library">Library</Link>
                <Link href="/privacy-policy">Privacy Policy</Link>
                <Link href="/terms-of-use">Terms of Use</Link>
              </nav>
            </div>

            <div className={styles.bottom}>
              <span>© {year} Business Nuggets from the Bible. All rights reserved.</span>
              <span>Faith • Wisdom • Enterprise</span>
            </div>
          </div>
        </footer>
      </div>
    </VisitorOnly>
  );
}
