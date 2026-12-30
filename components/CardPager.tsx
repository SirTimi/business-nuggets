import Link from "next/link";

import { cardPageHref } from "@/lib/card-pages";

const active = "bn-button inline-flex min-h-11 items-center rounded-lg border border-[#E28906] px-5 font-semibold text-[#79500A] transition hover:bg-[#E28906] hover:text-[#080808]";
const idle = "inline-flex min-h-11 items-center rounded-lg border border-black/15 px-5 font-semibold text-[#211E19]/40";

/** Previous / "Page 2 of 10" / Next, as plain links. Draws nothing when there is one page. */
export default function CardPager({
  path,
  page,
  pages,
  keep,
  anchor,
  label,
}: {
  path: string;
  page: number;
  pages: number;
  /** Other address parameters to carry along (a selected segment, say). */
  keep?: Record<string, string | undefined>;
  /** The id of the list, so the new page opens at the list. */
  anchor?: string;
  label: string;
}) {
  if (pages <= 1) return null;

  return (
    <nav aria-label={label} className="mt-8 flex flex-wrap items-center justify-center gap-4 text-[13px] text-[#211E19]">
      {page > 1 ? (
        <Link href={cardPageHref(path, page - 1, keep, anchor)} className={active}>Previous</Link>
      ) : (
        <span aria-disabled="true" className={idle}>Previous</span>
      )}

      <span aria-current="page">Page {page} of {pages}</span>

      {page < pages ? (
        <Link href={cardPageHref(path, page + 1, keep, anchor)} className={active}>Next</Link>
      ) : (
        <span aria-disabled="true" className={idle}>Next</span>
      )}
    </nav>
  );
}
