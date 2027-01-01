import Link from "next/link";

import {
  ArrowRight,
  Music2,
} from "lucide-react";

import Navbar from "@/components/navbar";
import Footer from "@/components/Footer";

import {
  authors as originalAuthors,
} from "@/lib/authors";

import { getSitePage } from "@/lib/site-pages";
import { SitePageBlock, SiteSectionExtras } from "@/components/SitePageBlock";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("Authors", "The authors and creators behind the teachings and musical works on Business Nuggets.", "/authors");

export default async function AuthorsPage() {
  const page = await getSitePage("authors");
  const authors = page.sections.map(section => {
    const original = originalAuthors.find(author => author.slug === section.id);
    return {
      slug: section.id,
      name: section.title,
      description: section.body,
      sourceSection: section,
      roleLabel: original?.roleLabel ?? "Contributor",
      works: original?.works ?? [],
    };
  });
  return (
    <div className="flex min-h-screen flex-col bn-cream-page bg-[#F5F0E8] text-[#211E19]">
      <Navbar />

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-5 py-10 sm:px-8 lg:px-10 lg:py-12">
        {/* BACK */}

        <Link
          href="/"
          className="text-[13px] font-medium text-[#E28906] transition hover:text-[#E28906]"
        >
          ← Home
        </Link>

        {/* HEADER */}

        <section className="mt-3">
          <h1 className="bn-hero-title font-serif text-[40px] leading-tight">
            {page.title}
          </h1>

          <p className="mt-3 text-[13px] leading-6 text-white/40">
            {page.introduction}
          </p>
        </section>

        {/* AUTHORS */}

        <section className="mt-8 grid gap-5 lg:grid-cols-2">
          {authors.map(
            (author) => author.sourceSection.kind && author.sourceSection.kind !== "author" ? (
              <div key={author.slug} className="lg:col-span-2"><SitePageBlock section={author.sourceSection} /></div>
            ) : (
              <article
                key={
                  author.slug
                }
                className="rounded-[10px] border border-white/10 bg-[#111111] p-5 sm:p-6"
              >
                <h2 className="font-serif text-[20px]">
                  {
                    author.name
                  }
                </h2>

                <p className="mt-4 text-[13px] font-semibold uppercase tracking-[0.08em] text-[#E28906]">
                  {
                    author.roleLabel
                  }
                </p>

                <p className="mt-4 text-[13px] leading-6 text-white/40">
                  {
                    author.description
                  }
                </p>

                <SiteSectionExtras section={author.sourceSection} />

                {/* WORKS */}

                <div className="mt-5 space-y-3">
                  {author.works
                    .slice(
                      0,
                      1,
                    )
                    .map(
                      (
                        work,
                      ) => (
                        <Link
                          key={
                            work.title
                          }
                          href={
                            work.href
                          }
                          className="group flex items-center gap-4 rounded-[8px] border border-white/10 bg-[#0C0C0C] p-3 transition hover:border-[#E28906]/35"
                        >
                          <div className="flex h-[52px] w-[62px] shrink-0 items-center justify-center rounded-md border border-white/[0.06] bg-[#181818] text-[#E28906]">
                            <Music2
                              size={
                                19
                              }
                            />
                          </div>

                          <div className="min-w-0 flex-1">
                            <h3 className="font-serif text-[14px] leading-5 text-white/90">
                              {
                                work.title
                              }
                            </h3>

                            <p className="mt-1 text-[13px] leading-4 text-white/30">
                              {
                                work.subtitle
                              }
                            </p>
                          </div>

                          <span className="hidden shrink-0 text-[13px] text-[#E28906] sm:block">
                            {
                              work.type
                            }{" "}
                            →
                          </span>
                        </Link>
                      ),
                    )}
                </div>

                <Link
                  href={`/authors/${author.slug}`}
                  className="bn-button mt-5 inline-flex min-h-9 items-center gap-2 rounded-md bg-[#E28906] px-4 text-[13px] font-semibold text-[#080808] transition hover:bg-[#E28906]"
                >
                  View{" "}
                  {author.name}
                  <ArrowRight
                    size={12}
                  />
                </Link>
              </article>
            ),
          )}
        </section>

        {/* CREDIT EXPLANATION */}

        <section className="mt-6 rounded-[10px] border border-white/10 bg-[#111111] p-5 sm:p-6">
          <h2 className="font-serif text-[20px]">
            Understanding the Credits
          </h2>

          <p className="mt-4 max-w-[950px] text-[13px] leading-6 text-white/40">
            Production, narration
            and musical
            collaboration are
            distinct
            contributions. This
            directory preserves the
            credits shown on the
            works; it does not infer
            narration roles,
            biographies or
            credentials where they
            have not been supplied.
          </p>

          <div className="mt-5 flex flex-wrap gap-5">
            <Link
              href="/musicals"
              className="text-[13px] font-medium text-[#E28906] transition hover:text-[#E28906]"
            >
              Explore Wisdom
              Musicals →
            </Link>

            <span className="text-white/20">
              •
            </span>

            <Link
              href="/philosophy"
              className="text-[13px] font-medium text-[#E28906] transition hover:text-[#E28906]"
            >
              Our Philosophy →
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}