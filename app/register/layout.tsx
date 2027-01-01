import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/page-metadata";

// The page in this folder runs in the browser, and only a server file can name the tab.
export const metadata: Metadata = pageMetadata("Create your account", "Create a free Business Nuggets account to open Nuggets each month, save the ones you want to keep and write notes.", "/register");

export default function RegisterLayout({ children }: { children: ReactNode }) {
  return children;
}
