"use client";

import { useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import type { FaqTopic } from "@/lib/faq-topics";
import styles from "./help.module.css";

/**
 * The FAQ page below the site header: the hero with its search box, the list
 * of topics, and the open topic's questions.
 *
 * Every topic's questions are in the page's HTML from the start and the others
 * are only hidden, so a search engine still receives every answer. The
 * browser's own "find in page" does not look inside hidden topics; the search
 * box here is what reaches all of them.
 */
export default function FaqBrowser({ title, topics }: { title: string; topics: FaqTopic[] }) {
  const [open, setOpen] = useState(0);
  const [query, setQuery] = useState("");

  const total = topics.reduce((sum, topic) => sum + topic.questions.length, 0);
  const wanted = query.trim().toLowerCase();
  const matches = wanted
    ? topics.flatMap(topic => topic.questions).filter(question => `${question.title} ${question.body}`.toLowerCase().includes(wanted))
    : [];

  return (
    <>
      <header className={styles.hero}>
        <div className={`${styles.wrap} ${styles.heroInner}`}>
          <p className={styles.eyebrow}>Help Centre</p>
          <h1>{title}</h1>
          <label className={styles.search}>
            <Search size={22} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder={`Search all ${total} questions`}
              aria-label={`Search all ${total} questions`}
            />
          </label>
        </div>
      </header>

      <div className={`${styles.wrap} ${styles.faq}`}>
        <nav className={styles.topics} aria-label="Question topics">
          <h2>Browse by topic</h2>
          <ul>
            {topics.map((topic, index) => (
              <li key={topic.name}>
                <button
                  type="button"
                  aria-current={!wanted && index === open ? "true" : undefined}
                  onClick={() => { setOpen(index); setQuery(""); }}
                >
                  {topic.name}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className={styles.answers}>
          {wanted ? (
            <section aria-live="polite">
              <h2>{matches.length === 1 ? "1 result" : `${matches.length} results`}</h2>
              {matches.length === 0 && (
                <p className={styles.none}>
                  No question mentions “{query.trim()}”. Try another word, or <Link href="/contact">contact us</Link>.
                </p>
              )}
              {matches.map(question => <Question key={question.id} question={question} />)}
            </section>
          ) : topics.map((topic, index) => (
            <section key={topic.name} hidden={index !== open}>
              <h2>{topic.name}</h2>
              {topic.questions.map((question, position) => <Question key={question.id} question={question} startOpen={position === 0} />)}
            </section>
          ))}
        </div>
      </div>
    </>
  );
}

// startOpen is read once: after that the reader's own clicks decide, and React leaves the element alone.
export function Question({ question, startOpen = false }: { question: { title: string; body: string }; startOpen?: boolean }) {
  return (
    <details open={startOpen || undefined}>
      <summary className={styles.question}>{question.title}</summary>
      <p className={styles.answer}>{question.body}</p>
    </details>
  );
}
