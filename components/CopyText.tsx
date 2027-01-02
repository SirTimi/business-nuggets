"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import styles from "./help.module.css";

/** Copies `text` to the clipboard and says so for two seconds. */
export default function CopyText({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={styles.copy}
      aria-label={label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          // No clipboard access (an old browser, or permission refused): the address is on the page to select by hand.
        }
      }}
    >
      {copied ? <Check size={26} aria-hidden="true" /> : <Copy size={26} aria-hidden="true" />}
      <span role="status">{copied ? "Copied" : ""}</span>
    </button>
  );
}
