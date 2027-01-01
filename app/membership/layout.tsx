import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/page-metadata";

// The page in this folder runs in the browser, and only a server file can name the tab.
export const metadata: Metadata = pageMetadata("Membership", "Compare Business Nuggets plans: what a free account includes and what Reader and Premium Reader membership add.", "/membership");

export default function MembershipLayout({ children }: { children: ReactNode }) {
  return children;
}
