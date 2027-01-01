"use client";

/**
 * The first thing a keyboard reaches on every page. It stays off screen until
 * it has focus, then jumps past the header to the page's main content, so
 * nobody has to tab through the whole menu on every page.
 *
 * Pages mark their content with <main>; none carries an id, so the jump finds
 * the element itself and does not depend on one.
 */
export default function SkipToContent() {
  return (
    <a
      href="#main-content"
      className="bn-skip-link"
      onClick={(event) => {
        const main = document.querySelector<HTMLElement>("main, [role='main']");
        if (!main) return;
        event.preventDefault();
        // Focus needs the element to be focusable; -1 keeps it out of the tab order.
        if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");
        main.focus({ preventScroll: true });
        main.scrollIntoView({ block: "start" });
      }}
    >
      Skip to content
    </a>
  );
}
