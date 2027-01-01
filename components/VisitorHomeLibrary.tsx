"use client";

import Link from "next/link";
import { nuggetExcerpt } from "@/lib/nugget-text";
import { displayTopicName } from "@/lib/topic-display";
import { useMemo, useState } from "react";
import styles from "@/app/visitor-home.module.css";

type HomeNugget = {
  slug: string;
  number: number;
  title: string;
  topic: string;
  tag: string;
  scriptureRef: string;
  keyPrinciple: string;
  marketplaceApplication: string;
  /** Set by the homepage from the API's access decision; absent means open. */
  lock?: "open" | "account" | "premium" | "limit" | "renew";
};

function cardAction(lock: HomeNugget["lock"]) {
  if (lock === "account") return "Free account ↗";
  if (lock === "premium" || lock === "limit" || lock === "renew") return "Premium ↗";
  return "Read insight ↗";
}

/*
  Each theme opens the Library searched for that word, across every Nugget.
  (These used to filter only the nine cards on this page, so "Leadership"
  could show a single card.)
*/
const themes = [
  { label: "All Nuggets", href: "/library" },
  { label: "Leadership", href: "/library?q=leadership" },
  { label: "Money & Stewardship", href: "/library?q=money" },
  { label: "Strategy", href: "/library?q=strategy" },
  { label: "Character", href: "/library?q=integrity" },
  { label: "Growth", href: "/library?q=growth" },
];

export default function VisitorHomeLibrary({ nuggets }: { nuggets: HomeNugget[] }) {
  const [term, setTerm] = useState("");

  const visible = useMemo(() => {
    const query = term.trim().toLowerCase();

    return nuggets.filter((nugget) => {
      const haystack = `${nugget.title} ${nugget.topic} ${nugget.tag} ${nugget.scriptureRef} ${nugget.keyPrinciple} ${nugget.marketplaceApplication}`.toLowerCase();
      const matchesSearch = !query || haystack.includes(query);
      return matchesSearch;
    });
  }, [nuggets, term]);

  // Only nine cards are on this page. Typing narrows them at once, and Enter
  // (or the button) carries the same words to the Library, which searches
  // every Nugget.
  const searchTerm = term.trim();
  const libraryHref = searchTerm ? `/library?q=${encodeURIComponent(searchTerm)}` : "/library";

  return (
    <>
      <form className={styles.searchbox} action="/library" method="get" role="search">
        <span className={styles.searchIcon} aria-hidden="true">⌕</span>
        <input
          type="search"
          name="q"
          aria-label="Search nuggets"
          placeholder="Search Leadership, Finance, Proverbs, Vision..."
          value={term}
          onChange={(event) => setTerm(event.target.value)}
        />
        <Link href={libraryHref} className={`bn-button ${styles.btn}`}>
          {searchTerm ? "Search Library ↗" : "Open Library ↗"}
        </Link>
      </form>

      <nav className={styles.pills} aria-label="Browse the Library by theme">
        {themes.map((item) => (
          <Link key={item.label} href={item.href} className={styles.pill}>
            {item.label}
          </Link>
        ))}
      </nav>

      {visible.length > 0 ? (
        <div className={styles.cards} id="visitor-home-cards">
          {visible.slice(0, 9).map((nugget) => (
            <article className={`visitor-nugget-card ${styles.card}`} key={nugget.slug}>
              <div className={styles.cardtop}>
                <span className={styles.cardtag}>{displayTopicName(nugget.topic || nugget.tag)}</span>
                <span className={styles.cardnum}>{String(nugget.number).padStart(2, "0")}</span>
              </div>

              <h3 className="bn-nugget-card-title"><Link href={`/nugget/${nugget.slug}`}>{nugget.title}</Link></h3>
              <p className={styles.cardExcerpt}>{nuggetExcerpt(nugget.keyPrinciple || nugget.marketplaceApplication)}</p>

              <div className={styles.cardfoot}>
                <span>{nugget.scriptureRef}</span>
                <Link href={`/nugget/${nugget.slug}`}>{cardAction(nugget.lock)}</Link>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className={styles.empty}>
          None of these nine match. <Link href={libraryHref}>Search the whole Library ↗</Link>
        </p>
      )}
    </>
  );
}
