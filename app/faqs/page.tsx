import Link from "next/link";
import FaqBrowser from "@/components/FaqBrowser";
import Footer from "@/components/Footer";
import Navbar from "@/components/navbar";
import PageNotice from "@/components/PageNotice";
import styles from "@/components/help.module.css";
import { faqTopics } from "@/lib/faq-topics";
import { getSitePage } from "@/lib/site-pages";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("FAQs", "Answers to common questions about Business Nuggets: what it is, what is free, how membership works and how to get help.", "/faqs");

export const dynamic = "force-dynamic";

// The questions are written in Admin, one section each. The page's introduction is not shown: the owner's design goes from the title straight to the search box.
export default async function FAQsPage() {
  const document = await getSitePage("faqs");
  const questions = document.sections.filter(section => section.title.trim() && section.body.trim());

  return (
    <div className={`flex flex-col ${styles.page}`}>
      <Navbar />
      <main className="flex-1">
        <FaqBrowser title={document.title} topics={faqTopics(questions)} />
        <div className={styles.wrap}>
          {document.notice && <div className="mb-8"><PageNotice light text={document.notice} /></div>}
          <section className={styles.cta}>
            <div>
              <h2>Still need help?</h2>
              <p>Get in touch with our support team.</p>
            </div>
            <Link href="/contact" className={styles.button}>Contact us</Link>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
