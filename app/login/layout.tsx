import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/page-metadata";

// The page in this folder runs in the browser, and only a server file can name the tab.
export const metadata: Metadata = pageMetadata("Log in", "Log in to your Business Nuggets account.", "/login");

export default function LoginLayout({ children }: { children: ReactNode }) {
  return children;
}
