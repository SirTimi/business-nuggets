import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import Navbar from "@/components/navbar";
import Footer from "@/components/Footer";

export const metadata = { title: "Password reset" };

export default function PasswordResetSuccessPage() {
  return (
    <div className="flex min-h-screen flex-col bn-cream-page bg-[#F5F0E8] text-[#211E19]">
      <Navbar />

      <main className="flex flex-1 items-center justify-center px-5 py-10 sm:px-6 sm:py-14 md:px-8 lg:px-10 lg:py-16">
        <section className="w-full max-w-[520px] rounded-2xl border border-white/10 bg-[#111111] p-5 sm:p-8 md:p-10">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#E28906]/30 bg-[#E28906]/[0.06] text-[#E28906]">
            <ShieldCheck size={21} />
          </div>

          <h1 className="bn-hero-title mt-5 font-serif text-[40px] leading-tight">
            Password Reset Complete
          </h1>

          <p className="mt-4 text-[16px] leading-7 text-white/50">
            Your password reset is complete. Return to Sign In to access your workspace with your new password.
          </p>

          <p className="mt-6 text-[12px] font-semibold uppercase tracking-[0.1em] text-[#E28906]">
            Confirmation state
          </p>

          <Link
            href="/login"
            className="bn-button mt-5 flex min-h-12 w-full items-center justify-center rounded-lg bg-[#E28906] px-5 text-[15px] font-semibold text-[#080808] transition hover:bg-[#E28906]"
          >
            Sign In
          </Link>

          <p className="mt-6 text-[14px] leading-6 text-white/40">
            Need help accessing your account?{" "}
            <Link
              href="/contact"
              className="font-medium text-white/65 transition hover:text-[#E28906]"
            >
              Support →
            </Link>
          </p>
        </section>
      </main>

      <Footer />
    </div>
  );
}
