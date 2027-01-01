import type { Metadata } from "next";
import type { ReactNode } from "react";

// The page in this folder runs in the browser, and only a server file can name the tab.
export const metadata: Metadata = { title: "History" };

export default function HistoryLayout({ children }: { children: ReactNode }) {
  return children;
}
