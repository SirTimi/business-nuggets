import type { ReactNode } from "react";
import Navbar from "@/components/navbar";
import Footer from "@/components/Footer";
import PageEyebrow from "@/components/PageEyebrow";

export default function InformationLayout({ title, introduction, eyebrow, children, light = false }: {
  title: string; introduction: string; eyebrow?: string; children: ReactNode; light?: boolean;
}) {
  return (
    <div className={`flex min-h-screen flex-col ${light ? "bg-[#F5F0E8] text-[#211E19]" : "bg-[#10110f] text-[#f9f5ed]"}`}>
      <Navbar />
      <main className={eyebrow
        ? "mx-auto w-[calc(100%-38px)] max-w-[1190px] flex-1 pt-16 pb-12 sm:pt-24 sm:pb-16 lg:w-[calc(100%-64px)]"
        : "mx-auto w-full max-w-[1050px] flex-1 px-5 py-12 sm:px-8 sm:py-16"}>
        <header className="mb-10 border-b border-[#E28906]/20 pb-8">
          {eyebrow && <PageEyebrow onLight={light}>{eyebrow}</PageEyebrow>}
          <h1 className={`bn-hero-title ${`font-serif text-[40px]! leading-tight ${eyebrow ? "mt-[27px]" : ""}`}`}>{title}</h1>
          <p className={`bn-prose mt-4 ${light ? "text-[#4F4941]" : "text-[#b4b2ab]"}`}>{introduction}</p>
        </header>
        {children}
      </main>
      <Footer />
    </div>
  );
}
