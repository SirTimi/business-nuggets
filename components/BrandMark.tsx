"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
let brandingRequest: Promise<string> | undefined;
export default function BrandMark() {
  const [logo, setLogo] = useState("");
  useEffect(() => {
    brandingRequest ??= fetch("/api/site-branding").then(async response => response.ok ? (await response.json()).logoUrl || "" : "").catch(() => "");
    let active = true;
    void brandingRequest.then(value => { if (active) setLogo(value); });
    return () => { active = false; };
  }, []);
  if (!logo) {
    // A copy sized for how it is shown (168 px wide, 2x for sharp screens): 20 kB
    // instead of the 256 kB original. It sits at the top of every page, so it
    // loads with the page rather than lazily.
    return <Image src="/images/business-nuggets-logo-336.webp" alt="" width={336} height={189} loading="eager"
      className="h-auto w-[132px] shrink-0 rounded px-2 py-1.5 sm:w-[168px] [@media(max-height:620px)]:w-[100px]" />;
  }
  return <span className="grid h-[46px] w-[46px] shrink-0 place-items-center border border-[#E28906] font-serif text-[26px] font-normal text-[#E28906]">
    {logo ? <Image src={logo} alt="" width={46} height={46} unoptimized className="h-full w-full object-contain" onError={() => setLogo("")} /> : "B"}
  </span>;
}
