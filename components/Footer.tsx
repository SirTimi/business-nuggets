import BrandMark from "@/components/BrandMark";
import CustomSitePageLinks from "@/components/CustomSitePageLinks";
import Link from "next/link";
import styles from "./Footer.module.css";

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className={`${styles.footer} bg-[#10110f] px-0 pb-7 pt-12 text-[#b8b5aa]`}>
      <div className="mx-auto w-[calc(100%-38px)] max-w-[1190px] lg:w-[calc(100%-64px)]">
        <div className="flex flex-col items-start justify-between gap-7 border-b border-[rgba(226,137,6,.19)] pb-10 md:flex-row">
          <div>
            <Link
              href="/"
              className="flex items-center gap-[13px]"
              aria-label="Business Nuggets home"
            >
              <BrandMark />
            </Link>

            <p className={`${styles.copy} mt-4 max-w-[340px] text-[#96938b]`}>
              Biblical principles. Practical wisdom. Purposeful enterprise.
            </p>
          </div>

          <nav
            className={`${styles.links} flex flex-wrap gap-x-[26px] gap-y-3 text-[#b8b5aa]`}
            aria-label="Footer navigation"
          >
            <Link href="/" className="transition hover:text-[#E28906]">
              Home
            </Link>
            <Link href="/library" className="transition hover:text-[#E28906]">
              Library
            </Link>
            <Link href="/membership" className="transition hover:text-[#E28906]">
              Membership
            </Link>
            <Link href="/philosophy" className="transition hover:text-[#E28906]">
              About Us
            </Link>
            <Link href="/faqs" className="transition hover:text-[#E28906]">
              FAQs
            </Link>
            <Link href="/contact" className="transition hover:text-[#E28906]">
              Contact
            </Link>
            <Link
              href="/privacy-policy"
              className="transition hover:text-[#E28906]"
            >
              Privacy Policy
            </Link>
            <Link
              href="/terms-of-use"
              className="transition hover:text-[#E28906]"
            >
              Terms of Use
            </Link>
            <CustomSitePageLinks variant="footer" />
          </nav>
        </div>

        <div className={`${styles.bottom} mt-6 flex flex-col justify-between gap-2 text-[#77776f] md:flex-row md:items-center`}>
          <span>© {year} Business Nuggets from the Bible. All rights reserved.</span>
          <span>Faith • Wisdom • Enterprise</span>
        </div>
      </div>
    </footer>
  );
}
