"use client";

import Link from "next/link";
import {
  useEffect,
  useState,
} from "react";
import {
  CheckCircle2,
  LoaderCircle,
  XCircle,
} from "lucide-react";

import { API_URL } from "@/lib/api";

export default function PaymentCallbackContent() {
  const [status, setStatus] =
    useState<
      | "verifying"
      | "success"
      | "error"
    >("verifying");

  const [isTopUp, setIsTopUp] = useState(false);

  const [message, setMessage] =
    useState(
      "Confirming your payment...",
    );

  useEffect(() => {
    const params =
      new URLSearchParams(
        window.location.search,
      );

    const reference =
      params.get("reference") ||
      params.get("trxref");

    const token =
      localStorage.getItem(
        "token",
      );

    if (!reference) {
      setStatus("error");
      setMessage(
        "Payment reference is missing.",
      );
      return;
    }

    if (!token) {
      setStatus("error");
      setMessage(
        "Please log in again to finish activating your Premium membership.",
      );
      return;
    }

    const paymentReference = reference;
    const authToken = token;

    let mounted = true;

    async function verify() {
      try {
        const response =
          await fetch(
            `${API_URL}/payments/verify/${encodeURIComponent(
              paymentReference,
            )}`,
            {
              headers: {
                Authorization:
                  `Bearer ${authToken}`,
              },
            },
          );

        const data =
          await response
            .json()
            .catch(() => ({}));

        if (!response.ok) {
          throw new Error(
            data.message ||
              "Payment could not be verified.",
          );
        }

        if (!mounted) {
          return;
        }

        window.dispatchEvent(
          new Event(
            "auth-change",
          ),
        );

        const topUpPayment = data?.purchaseType === "topup";
        setIsTopUp(topUpPayment);
        setStatus("success");
        setMessage(topUpPayment
          ? "Payment verified. Your Top-up Nugget credits are now in your account. Each credit expires 3 months after purchase. Unused credits carry over when you renew or upgrade."
          : "Payment verified. Your Premium subscription is active." +
            (data?.autoRenew?.enabled
              ? ` Automatic renewal is on: ${data.autoRenew.cardLabel || "your card"} will be charged the day before your plan ends. You can turn it off on your membership page.`
              : data?.autoRenew?.requested
                ? " Automatic renewal could not be set up, because this payment method cannot be charged again without you. We will remind you before your plan ends."
                : ""));
      } catch (error) {
        if (!mounted) {
          return;
        }

        setStatus("error");
        setMessage(
          error instanceof Error
            ? error.message
            : "Payment could not be verified.",
        );
      }
    }

    void verify();

    return () => {
      mounted = false;
    };
  }, []);

  return (
    <main className="mx-auto flex w-full max-w-[760px] flex-1 items-center px-5 py-16 sm:px-8">
      <section className="w-full rounded-[12px] border border-white/10 bg-[#111111] p-7 text-center sm:p-10">
        {status === "verifying" && (
          <LoaderCircle
            size={34}
            className="mx-auto animate-spin text-[#E28906]"
          />
        )}

        {status === "success" && (
          <CheckCircle2
            size={36}
            className="mx-auto text-emerald-400"
          />
        )}

        {status === "error" && (
          <XCircle
            size={36}
            className="mx-auto text-red-400"
          />
        )}

        <h1 className="bn-hero-title mt-5 font-serif text-[32px] leading-tight text-[#FAF9F6]">
          {status === "verifying"
            ? "Verifying Payment"
            : status === "success"
              ? isTopUp ? "Top-up Credits Added" : "Premium Unlocked"
              : "Payment Verification"}
        </h1>

        <p className="mx-auto mt-3 max-w-[560px] text-[13px] leading-6 text-white/45">
          {message}
        </p>

        {status === "success" && (
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href="/library"
              className="bn-button inline-flex min-h-11 items-center justify-center rounded-md bg-[#E28906] px-5 text-[13px] font-semibold text-[#080808] transition hover:bg-[#E28906]"
            >
              {isTopUp ? "Use My Nuggets" : "Open Full Library"}
            </Link>

            <Link
              href="/membership"
              className="bn-button inline-flex min-h-11 items-center justify-center rounded-md border border-white/10 px-5 text-[13px] text-white/60 transition hover:border-[#E28906]/40 hover:text-white"
            >
              Membership
            </Link>
          </div>
        )}

        {status === "error" && (
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href="/membership"
              className="bn-button inline-flex min-h-11 items-center justify-center rounded-md bg-[#E28906] px-5 text-[13px] font-semibold text-[#080808] transition hover:bg-[#E28906]"
            >
              Return to Membership
            </Link>

            <Link
              href="/login"
              className="bn-button inline-flex min-h-11 items-center justify-center rounded-md border border-white/10 px-5 text-[13px] text-white/60 transition hover:border-[#E28906]/40 hover:text-white"
            >
              Log In
            </Link>
          </div>
        )}
      </section>
    </main>
  );
}
