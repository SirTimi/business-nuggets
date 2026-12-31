"use client";

import {
  useLayoutEffect,
  useState,
} from "react";

import {
  useRouter,
} from "next/navigation";

/*
  Wraps the visitor homepage. A signed-in member who lands on it is sent to
  their own home page; everyone else sees the page.

  The page is part of the HTML the server sends, so it shows without
  JavaScript, shows before the scripts have loaded, and can be read by search
  engines and link previews. (It used to be an empty dark screen until the
  scripts had run.)

  The short script below runs as the browser reads the page, before anything
  is painted. For a signed-in member it hides the page, so they do not see
  the visitor homepage flash by on the way to their own.
*/
const HIDE_FOR_MEMBERS =
  'try{if(localStorage.getItem("token"))document.currentScript.parentElement.style.visibility="hidden"}catch(e){}';

export default function VisitorOnly({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();

  const [member, setMember] =
    useState(false);

  useLayoutEffect(() => {
    let token: string | null = null;

    try {
      token =
        localStorage.getItem("token");
    } catch {
      // Storage is blocked in this browser: treat as a visitor.
    }

    if (token) {
      setMember(true);
      router.replace("/home");
    }
  }, [router]);

  if (member) {
    return (
      <div className="min-h-screen bg-[#080808]" />
    );
  }

  return (
    <div suppressHydrationWarning>
      <script
        dangerouslySetInnerHTML={{
          __html: HIDE_FOR_MEMBERS,
        }}
      />
      {children}
    </div>
  );
}
