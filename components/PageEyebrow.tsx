import type { ReactNode } from "react";

/**
 * The small label above a page title. `onLight` is for cream pages that do not
 * opt into the cream-page palette: amber on cream is 2.4:1, the darker amber 6.2:1.
 */
export default function PageEyebrow({ children, onLight = false }: { children: ReactNode; onLight?: boolean }) {
  return (
    <div className={`flex items-center gap-[14px] text-[13px]! font-extrabold leading-[16px]! tracking-[0.25em] uppercase ${onLight ? "text-[#79500A]" : "text-[#E28906]"}`}>
      <span aria-hidden="true" className="h-px w-9 shrink-0 bg-[#E28906]" />
      <span>{children}</span>
    </div>
  );
}
