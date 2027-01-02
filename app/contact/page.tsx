import Link from "next/link";
import { ArrowRight, Lock, Mail } from "lucide-react";
import CopyText from "@/components/CopyText";
import { Question } from "@/components/FaqBrowser";
import Footer from "@/components/Footer";
import Navbar from "@/components/navbar";
import PageNotice from "@/components/PageNotice";
import { SitePageBlock, SiteSectionExtras } from "@/components/SitePageBlock";
import styles from "@/components/help.module.css";
import { API_URL } from "@/lib/api";
import { contactAnswers } from "@/lib/faq-topics";
import { getSitePage } from "@/lib/site-pages";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("Contact", "Get in touch with the Business Nuggets team for help with your account, membership or payments.", "/contact");

export const dynamic = "force-dynamic";
async function getSupportEmail(): Promise<string | null> {
  try {
    const response = await fetch(`${API_URL}/settings/public`, { cache: "no-store", signal: AbortSignal.timeout(10000) });
    if (response.ok) {
      const settings = await response.json();
      if (typeof settings.supportEmail === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settings.supportEmail)) return settings.supportEmail;
    }
  } catch (error) { console.error("Could not load contact details", error); }
  return null;
}

/*
  The text is edited in Admin; where each piece sits is decided here.

    introduction ........ under the title
    section "support" ... the white panel: its title and text, then the support address from Settings
    section "answers" ... the dark panel: its title, then three questions from the FAQ page
                          (its own text is not shown; the questions take its place)
    anything else ....... a block under the two panels
*/
export default async function ContactPage() {
  const [document, faqs, email] = await Promise.all([getSitePage("contact"), getSitePage("faqs"), getSupportEmail()]);
  const support = document.sections.find(section => section.id === "support");
  const answers = document.sections.find(section => section.id === "answers");
  const others = document.sections.filter(section => section !== support && section !== answers);
  const questions = contactAnswers(faqs.sections.filter(section => section.title.trim() && section.body.trim()));

  return (
    <div className={`flex flex-col ${styles.page}`}>
      <Navbar />
      <main className="flex-1">
        <header className={styles.hero}>
          <div className={`${styles.wrap} ${styles.heroInner}`}>
            <p className={styles.eyebrow}>Get in touch</p>
            <h1>{document.title}</h1>
            <p className={styles.lead}>{document.introduction}</p>
          </div>
        </header>

        <div className={styles.wrap}>
          {document.notice && <div className="mt-8"><PageNotice light text={document.notice} /></div>}
          <div className={styles.contact}>
            {support && (
              <section className={styles.panel}>
                <h2>{support.title}</h2>
                <p>{support.body}</p>
                {email ? (
                  <>
                    <div className={styles.email}>
                      <span>{email}</span>
                      <CopyText text={email} label="Copy the support email address" />
                    </div>
                    <a href={`mailto:${email}`} className={styles.button}><Mail size={30} aria-hidden="true" />{support.title}</a>
                    <p className={styles.caption}>Opens your email app.</p>
                  </>
                ) : <p role="status">Contact details are temporarily unavailable. Please try again later.</p>}
                <SiteSectionExtras section={support} />
                <div className={styles.safe}><Lock size={26} aria-hidden="true" />Never share your password or verification codes.</div>
              </section>
            )}
            {answers && (
              <section className={styles.dark}>
                <h2>{answers.title}</h2>
                {questions.map(question => <Question key={question.id} question={question} />)}
                <Link href="/faqs" className={styles.more}>View all FAQs <ArrowRight size={24} aria-hidden="true" /></Link>
              </section>
            )}
          </div>
          {others.length > 0 && (
            <div className="grid gap-6 pb-12 md:grid-cols-2">
              {others.map(section => <SitePageBlock light key={section.id} section={section} />)}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
