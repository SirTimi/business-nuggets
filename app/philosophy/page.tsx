import Link from "next/link";
import Footer from "@/components/Footer";
import Navbar from "@/components/navbar";
import PageNotice from "@/components/PageNotice";
import { SitePageBlock, SiteSectionExtras } from "@/components/SitePageBlock";
import { closingLink, topicsNamedIn } from "@/lib/about-page";
import { openingQuestion } from "@/lib/opening-question";
import { getSitePage } from "@/lib/site-pages";
import { pageMetadata } from "@/lib/page-metadata";
import type { SiteSection } from "@/lib/legal-pages";
import styles from "./about.module.css";

export const metadata = pageMetadata("About Us", "Why Business Nuggets exists: Scripture as a practical guide for business, leadership and work.", "/philosophy");

export const dynamic = "force-dynamic";

const isText = (section: SiteSection) => !section.kind || section.kind === "text";

/*
  The text is edited in Admin; where each piece sits is decided here.

    notice ................ the label above the title
    title ................. the title
    introduction .......... its opening question sits under the title, its first
                            paragraph beside the photo, the rest beside "vision"
    section "vision" ...... right of the introduction
    section "scripture" ... the dark band, with the topics it names listed beside it
    "principle-…" ......... white cards, two to a row; the last one closes the page, centred
    anything else ......... a plain block under the cards
*/
export default async function PhilosophyPage() {
  const document = await getSitePage("about");
  const { question, rest } = openingQuestion(document.introduction);
  // Without an opening question, the whole introduction is the hero's text.
  const [beside, ...others] = question ? rest.split(/\n\s*\n/) : [];
  const more = others.join("\n\n");
  // A short notice reads as the label above the title; a longer one is a real notice.
  const label = document.notice && document.notice.length <= 40 ? document.notice : "";

  const byId = (id: string) => document.sections.find(section => section.id === id && isText(section));
  const library = byId("vision");
  const topicBand = byId("scripture");
  const principles = document.sections.filter(section => section.id.startsWith("principle-") && isText(section));
  const closing = principles.at(-1);
  const cards = principles.slice(0, -1);
  const placed = new Set([library, topicBand, ...principles]);
  const extra = document.sections.filter(section => !placed.has(section));

  const topics = topicBand ? topicsNamedIn(topicBand.body) : [];
  const ending = closing ? closingLink(closing.body) : null;

  return (
    <div className={`flex flex-col ${styles.page}`}>
      <Navbar />
      <main className="flex-1">
        <header className={styles.hero}>
          <p className={styles.eyebrow}>{label || "About"}</p>
          <h1>{document.title}</h1>
          <p className={styles.lead}>{question || rest}</p>
        </header>

        {!label && document.notice && <div className={styles.notice}><PageNotice light text={document.notice} /></div>}

        {beside && (
          <section className={styles.photoBand}>
            <p>{beside}</p>
            <div className={styles.photo} role="img" aria-label="An open Bible, an old book and a fountain pen on a wooden desk" />
          </section>
        )}

        {(more || library) && (
          <section className={`${styles.pair} ${more && library ? "" : styles.single}`}>
            {more && <p className={styles.justified}>{more}</p>}
            {more && library && <span className={styles.rule} aria-hidden="true" />}
            {library && (
              <div>
                <h2>{library.title}</h2>
                <p className={styles.justified}>{library.body}</p>
                <SiteSectionExtras section={library} />
              </div>
            )}
          </section>
        )}

        {topicBand && (
          <section className={styles.topicBand}>
            <div className={`${styles.topicInner} ${topics.length ? "" : styles.single}`}>
              <div>
                <h2>{topicBand.title}</h2>
                <p>{topicBand.body}</p>
                <SiteSectionExtras section={topicBand} />
              </div>
              {topics.length > 0 && (
                <>
                  <span className={styles.rule} aria-hidden="true" />
                  <ul aria-label="Topics">
                    {topics.map(topic => (
                      <li key={topic}><Link href={`/search?q=${encodeURIComponent(topic)}`}>{topic}</Link></li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </section>
        )}

        {cards.length > 0 && (
          <div className={styles.cards}>
            {cards.map(section => (
              <section key={section.id} className={styles.card}>
                <h2>{section.title}</h2>
                <p>{section.body}</p>
                <SiteSectionExtras section={section} />
              </section>
            ))}
          </div>
        )}

        {extra.length > 0 && (
          <div className={styles.others}>
            {extra.map(section => isText(section)
              ? <section key={section.id}><h2>{section.title}</h2><p>{section.body}</p><SiteSectionExtras section={section} /></section>
              : <SitePageBlock key={section.id} light section={section} />)}
          </div>
        )}

        {closing && ending && (
          <section className={styles.closing}>
            <h2>{closing.title}</h2>
            <p>{ending.text}</p>
            {ending.link && <Link href="/library" className={styles.closingLink}>{ending.link}</Link>}
            <SiteSectionExtras section={closing} />
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
