import type { Metadata } from "next";
import type { ReactNode } from "react";

// The page in this folder runs in the browser, and only a server file can name the tab.
// The template is repeated here: a folder that names itself stops the site-wide one
// from reaching the pages beneath it (Saved Nuggets, Playlists, Account Settings).
export const metadata: Metadata = { title: { default: "Wisdom Library", template: "%s | Business Nuggets" } };

export default function LibraryLayout({ children }: { children: ReactNode }) {
  return children;
}
