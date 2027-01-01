import { loadSiteBranding } from "@/lib/site-branding";
import { SITE_URL } from "@/lib/site-url";
import type { Metadata } from "next";
import { DM_Sans, Newsreader } from "next/font/google";
import AuthCookieSync from "@/components/AuthCookieSync";
import SkipToContent from "@/components/SkipToContent";
import GlobalAudioPlayerProvider from "@/components/GlobalAudioPlayerProvider";
import "./globals.css";
import "./corporate-theme.css";
import "./brand-palette.css";
import "./dropdowns.css";
import "./subscription-modal.css";
import "./reference-design-system.css";
import "./visitor-chrome.css";
import "./cream-pages.css";

const SITE_DESCRIPTION =
  "Business Nuggets from the Bible: short, practical lessons from Scripture on leadership, money, integrity and work, to read or listen to.";

// Shown on a shared link when no picture has been set in Admin. 1200 x 630 is the size link previews expect.
const DEFAULT_SOCIAL_IMAGE = { url: "/images/social-card.png", width: 1200, height: 630, alt: "Business Nuggets from the Bible" };

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

// Headings, Nugget titles and scripture. A text serif: it holds up in 14 to 20 px card
// titles on dark panels, where the display face it replaced (Playfair Display) broke up.
// Only the weight axis is loaded. The optical-size axis more than doubles the download
// (286 kB against 125 kB for regular and italic) and the default cut is the sturdy one.
// The italic is loaded because scripture is set in it; without it the browser slants the
// upright letters instead.
const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  style: ["normal", "italic"],
});

export async function generateMetadata(): Promise<Metadata> {
  const branding = await loadSiteBranding();
  const socialImage = branding.socialImageUrl || DEFAULT_SOCIAL_IMAGE;
  return {
    // Each page names itself; this adds the site name after it. A page that sets no
    // title of its own gets the default.
    title: { default: "Business Nuggets | Biblical wisdom for business", template: "%s | Business Nuggets" },
    description: SITE_DESCRIPTION,
    // Relative addresses in metadata (the share picture, each page's own address) are completed from this.
    metadataBase: new URL(SITE_URL),
    ...(branding.faviconUrl && { icons: { icon: branding.faviconUrl } }),
    // The card a shared link shows. Its name and text are filled from each page's own
    // title and description; the picture is the one set in Admin, or the site's own.
    openGraph: { siteName: "Business Nuggets", type: "website", locale: "en_NG", images: [socialImage] },
    twitter: { card: "summary_large_image", images: [socialImage] },
  };
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${dmSans.variable} ${newsreader.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <SkipToContent />
        <AuthCookieSync />
        <GlobalAudioPlayerProvider>{children}</GlobalAudioPlayerProvider>
      </body>
    </html>
  );
}
