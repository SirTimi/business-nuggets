/**
 * Page-number strip for the Wisdom Library: the first page, the last page, the
 * current page and the one on each side of it, with an ellipsis where pages are
 * left out. At most seven entries, so the strip and its previous and next
 * arrows stay on one row. (It used to show fifteen in a row plus the last two,
 * which wrapped onto a second line and left the next arrow alone there.)
 * "ellipsis" is presentational only.
 */
export function libraryPageNumbers(totalPages: number, currentPage: number): Array<number | "ellipsis"> {
  const total = Math.max(1, Math.floor(totalPages));
  const current = Math.min(total, Math.max(1, Math.floor(currentPage)));

  if (total <= 7) {
    return Array.from({ length: total }, (_, index) => index + 1);
  }

  // Near either end the window slides inward, so the strip keeps the same length
  // and the buttons do not jump about as the reader moves from page to page.
  const middle = Math.min(Math.max(current, 3), total - 2);
  const shown = [...new Set([1, middle - 1, middle, middle + 1, total])].sort((a, b) => a - b);

  const pages: Array<number | "ellipsis"> = [];
  shown.forEach((page, index) => {
    const gap = index === 0 ? 0 : page - shown[index - 1] - 1;
    // One hidden page is shown as itself: an ellipsis would take the same room and say less.
    if (gap === 1) pages.push(page - 1);
    else if (gap > 1) pages.push("ellipsis");
    pages.push(page);
  });
  return pages;
}

/** Whether a page button is one of the current page's neighbours, which narrow screens leave out. */
export function isNeighbourPage(page: number, totalPages: number, currentPage: number): boolean {
  return page !== 1 && page !== totalPages && page !== currentPage;
}
