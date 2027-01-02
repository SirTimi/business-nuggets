import Link from "next/link";
import Footer from "@/components/Footer";
import Navbar from "@/components/navbar";
import PageEyebrow from "@/components/PageEyebrow";
import PageNotice from "@/components/PageNotice";
import { SitePageBlock, SiteSectionExtras } from "@/components/SitePageBlock";
import { openingQuestion } from "@/lib/opening-question";
import { getSitePage } from "@/lib/site-pages";
import { pageMetadata } from "@/lib/page-metadata";
import type { SiteSection } from "@/lib/legal-pages";
import styles from "./about.module.css";

export const metadata = pageMetadata("About Us", "Why Business Nuggets exists: Scripture as a practical guide for business, leadership and work.", "/philosophy");

export const dynamic = "force-dynamic";

// The text is edited in Admin; the section's id decides how it is laid out.
function Section({ section }: { section: SiteSection }) {
  if (section.kind && section.kind !== "text") return <div className={styles.wide}><SitePageBlock light section={section} /></div>;

  const text = <p className={`bn-prose ${styles.text}`}>{section.body}</p>;

  if (section.id === "vision") {
    return (
      <section className={`${styles.wide} ${styles.split}`}>
        <div className={styles.photo} role="img" aria-label="A pen beside an old book on a wooden desk" />
        <div><h2>{section.title}</h2>{text}<SiteSectionExtras section={section} /></div>
      </section>
    );
  }
  if (section.id === "scripture") {
    // Originally a verse; an admin may have made it an ordinary section.
    const isVerse = /^\s*[“"]/.test(section.body);
    return (
      <section className={`${styles.wide} ${styles.panel}`}>
        <h2>{section.title}</h2>
        <div>{isVerse ? <blockquote>{section.body}</blockquote> : text}<SiteSectionExtras section={section} /></div>
      </section>
    );
  }
  return (
    <section className={section.id.startsWith("principle-") ? styles.card : `${styles.wide} ${styles.plain}`}>
      <h2>{section.title}</h2>{text}<SiteSectionExtras section={section} />
    </section>
  );
}

export default async function PhilosophyPage() {
  const document = await getSitePage("about");
  const { question, rest } = openingQuestion(document.introduction);
  // Without an opening question, the whole introduction is the hero's text.
  const [first, ...others] = question ? rest.split(/\n\s*\n/) : [];
  // A short notice reads as the label above the title; a longer one is a real notice.
  const label = document.notice && document.notice.length <= 40 ? document.notice : "";

  return (
    <div className={`flex flex-col ${styles.page}`}>
      <Navbar />
      <main className="flex-1">
        <header className={styles.hero}>
          <div className={`${styles.container} ${styles.heroInner}`}>
            <PageEyebrow>{label || "About"}</PageEyebrow>
            <h1 className="bn-hero-title">{document.title}</h1>
            <p className={styles.lead}>{question || rest}</p>
            <div className={styles.actions}>
              <Link href="/library" className={`bn-button ${styles.button}`}>Explore the Library</Link>
              <Link href="/library?tab=Scripture+Matrix" className={`bn-button ${styles.buttonOutline}`}>Browse Scripture Index</Link>
            </div>
          </div>
        </header>

        <div className={`${styles.container} ${styles.body}`}>
          {!label && <PageNotice light text={document.notice} />}
          {first && (
            <div className={styles.intro}>
              <p className={styles.introFirst}>{first}</p>
              {others.length > 0 && <p className={`bn-prose ${styles.text}`}>{others.join("\n\n")}</p>}
            </div>
          )}
          <div className={styles.sections}>
            {document.sections.map(section => <Section key={section.id} section={section} />)}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
