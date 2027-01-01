import type { ReactNode } from "react";

import styles from "../personalization-typography.module.css";

export const metadata = { title: "You are all set" };

export default function OnboardingCompleteLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <div className={styles.screen}>{children}</div>;
}
