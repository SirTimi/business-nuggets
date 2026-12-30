"use client";

import {
  useEffect,
  useState,
} from "react";

import {
  useRouter,
} from "next/navigation";

type AuthRouteGuardProps = {
  children: React.ReactNode;

  /*
   * protected:
   * Only logged-in users can see the page.
   *
   * guest:
   * Only logged-out visitors should see it.
   */
  type: "protected" | "guest";
};

export default function AuthRouteGuard({
  children,
  type,
}: AuthRouteGuardProps) {
  const router = useRouter();

  const [checking, setChecking] =
    useState(true);

  useEffect(() => {
    const token =
      localStorage.getItem("token");

    const loggedIn =
      Boolean(token);

    /*
     * Logged-out user trying to access a member page.
     * The member homepage falls back to the visitor homepage. Every other
     * page sends them to log in and brings them back afterwards, instead
     * of dropping them on the homepage with no explanation.
     */
    if (
      type === "protected" &&
      !loggedIn
    ) {
      const path =
        window.location.pathname;

      router.replace(
        path === "/home"
          ? "/"
          : `/login?next=${encodeURIComponent(path + window.location.search)}`,
      );
      return;
    }

    /*
     * Logged-in user visiting the
     * visitor landing page.
     */
    if (
      type === "guest" &&
      loggedIn
    ) {
      router.replace("/home");
      return;
    }

    setChecking(false);
  }, [router, type]);

  if (checking) {
    return (
      <div className={`flex min-h-screen items-center justify-center text-[14px] ${type === "protected" ? "bn-cream-page bg-[#F5F0E8] text-[#4F4941]" : "bg-[#080808] text-white/45"}`}>
        Loading...
      </div>
    );
  }

  return <>{children}</>;
}