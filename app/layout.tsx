import { loadSiteBranding } from "@/lib/site-branding";
import type { Metadata } from "next";
import { DM_Sans, Newsreader } from "next/font/google";
import AuthCookieSync from "@/components/AuthCookieSync";
import GlobalAudioPlayerProvider from "@/components/GlobalAudioPlayerProvider";
import "./globals.css";
import "./corporate-theme.css";
import "./brand-palette.css";
import "./dropdowns.css";
import "./subscription-modal.css";
import "./reference-design-system.css";
import "./visitor-chrome.css";
import "./cream-pages.css";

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
  return {
    // Each page names itself; this adds the site name after it. A page that sets no
    // title of its own gets the default.
    title: { default: "Business Nuggets | Biblical wisdom for business", template: "%s | Business Nuggets" },
    description: "Biblical business wisdom for the marketplace.",
    ...(branding.faviconUrl && { icons: { icon: branding.faviconUrl } }),
    ...(branding.socialImageUrl && { openGraph: { images: [branding.socialImageUrl] }, twitter: { card: "summary_large_image", images: [branding.socialImageUrl] } }),
  };
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${dmSans.variable} ${newsreader.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <AuthCookieSync />
        <GlobalAudioPlayerProvider>{children}</GlobalAudioPlayerProvider>
      </body>
    </html>
  );
}
