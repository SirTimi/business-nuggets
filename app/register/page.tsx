"use client";

import Navbar from "@/components/navbar";
import Footer from "@/components/Footer";
import Link from "next/link";
import PasswordInput from "@/components/PasswordInput";
import { postAuthDestination } from "@/lib/auth-return";
import AuthContinueLink from "@/components/AuthContinueLink";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function RegisterPage() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    if (!agreed) {
      setError("Please agree to the Terms of Use and Privacy Policy");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/member/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          email,
          password,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(
          Array.isArray(data.message)
            ? data.message.join(", ")
            : data.message || "Registration failed",
        );
        return;
      }

      if (!data.token || !data.user) {
        setError("The server did not return a complete member session.");
        return;
      }

      // This is a harmless session marker, not the real JWT.
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));
      window.dispatchEvent(new Event("auth-change"));
      router.push(postAuthDestination());
    } catch {
      setError("Could not connect to the server");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#080808] text-[#FAF9F6]">
      <Navbar />

      <main className="flex flex-1 items-center justify-center px-5 py-10 sm:px-6 sm:py-14 md:px-8 lg:px-10 lg:py-16">
        <section className="w-full max-w-[560px] rounded-2xl border border-white/10 bg-[#111111] p-5 sm:p-8 md:p-10">
          <div className="mb-7 text-center">
            <Link href="/" aria-label="Business Nuggets home" className="mb-4 inline-block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/business-nuggets-logo-336.webp"
                alt="Business Nuggets"
                width={168}
                height={95}
                className="h-auto w-[168px]"
              />
            </Link>

            <p className="mb-3 text-[13px] font-semibold uppercase tracking-[0.18em] text-[#E28906]">
              Business Nuggets
            </p>

            <h1 className="bn-hero-title font-serif text-[45px]! font-semibold leading-tight text-[#FAF9F6]">
              Create Your Account
            </h1>

            <p className="mx-auto mt-3 max-w-md text-[16px] leading-7 text-white/50">
              Join a global network of purpose-driven marketplace leaders.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="register-name" className="mb-2 block text-[14px] font-medium text-white/70">
                Full name
              </label>
              <input
                id="register-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Nehemiah Vance"
                required
                autoComplete="name"
                className="h-12 w-full rounded-lg border border-white/10 bg-[#080808] px-4 text-[16px] text-[#FAF9F6] outline-none placeholder:text-[#8A8781] focus:border-[#E28906]"
              />
            </div>

            <div>
              <label htmlFor="register-email" className="mb-2 block text-[14px] font-medium text-white/70">
                Email address
              </label>
              <input
                id="register-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. builder@jerusalemcorp.org"
                required
                autoComplete="email"
                className="h-12 w-full rounded-lg border border-white/10 bg-[#080808] px-4 text-[16px] text-[#FAF9F6] outline-none placeholder:text-[#8A8781] focus:border-[#E28906]"
              />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="register-password" className="mb-2 block text-[14px] font-medium text-white/70">
                  Password
                </label>
                <PasswordInput
                  id="register-password"
                  visibilityLabel="password" aria-label="Password" aria-describedby="password-rule"

                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Secure password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className="h-12 w-full rounded-lg border border-white/10 bg-[#080808] px-4 text-[16px] text-[#FAF9F6] outline-none placeholder:text-[#8A8781] focus:border-[#E28906]"
                />
                <p id="password-rule" className="mt-2 text-[13px] leading-5 text-white/50">
                  At least 8 characters.
                </p>
              </div>

              <div>
                <label htmlFor="register-confirm-password" className="mb-2 block text-[14px] font-medium text-white/70">
                  Confirm password
                </label>
                <PasswordInput
                  id="register-confirm-password"
                  visibilityLabel="confirm password" aria-label="Confirm password"

                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className="h-12 w-full rounded-lg border border-white/10 bg-[#080808] px-4 text-[16px] text-[#FAF9F6] outline-none placeholder:text-[#8A8781] focus:border-[#E28906]"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-start gap-3 text-[14px] leading-6 text-white/50">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-1 h-4 w-4 shrink-0"
              />
              <span>
                I agree to the{" "}
                <Link href="/terms-of-use" target="_blank" className="text-[#E28906] underline underline-offset-2">
                  Terms of Use
                </Link>{" "}
                and{" "}
                <Link href="/privacy-policy" target="_blank" className="text-[#E28906] underline underline-offset-2">
                  Privacy Policy
                </Link>
                .
              </span>
            </label>

            {error && (
              <p className="rounded-lg border border-[#B54A4A]/30 bg-[#B54A4A]/10 px-4 py-3 text-center text-[14px] text-[#D98383]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="min-h-12 w-full rounded-lg bg-[#E28906] px-5 text-[15px] font-semibold text-[#080808] transition hover:bg-[#E28906] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Creating Account..." : "Create Account"}
            </button>
          </form>

          <p className="mt-7 text-center text-[14px] leading-6 text-white/50">
            Already have an account?{" "}
            <AuthContinueLink
              href="/login"
              className="font-medium text-[#E28906] transition hover:text-[#E28906]"
            >
              Sign in
            </AuthContinueLink>
          </p>
        </section>
      </main>

      <Footer />
    </div>
  );
}
