import type { ReactNode } from "react";

import styles from "../personalization-typography.module.css";

export const metadata = { title: "Welcome" };

export default function OnboardingLayout({ children }: { children: ReactNode }) {
  return <div className={styles.screen}>{children}</div>;
}
