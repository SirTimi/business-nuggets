import {
  cookies,
} from "next/headers";
import {
  NextRequest,
  NextResponse,
} from "next/server";

import { API_URL } from "@/lib/api";
import { visitorHeaders } from "@/lib/client-ip";
import {
  MEMBER_REMEMBER_COOKIE,
  MEMBER_SESSION_COOKIE,
  clearMemberSessionCookies,
  setMemberSessionCookies,
} from "@/lib/member-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
) {
  const cookieStore =
    await cookies();

  const token =
    cookieStore.get(
      MEMBER_SESSION_COOKIE,
    )?.value;

  if (!token) {
    // A visitor who has never signed in is not an error. Answering 200 keeps
    // a red "401" out of the browser console on every public page. A cookie
    // that is present but no longer valid still answers 401 below.
    return NextResponse.json({
      authenticated: false,
    });
  }

  let upstream: Response;

  try {
    upstream = await fetch(
      `${API_URL}/users/me`,
      {
        headers: {
          ...visitorHeaders(
            request.headers,
          ),
          Authorization:
            `Bearer ${token}`,
          Accept:
            "application/json",
        },
        cache: "no-store",
      },
    );
  } catch {
    return NextResponse.json(
      {
        message:
          "Session service temporarily unavailable",
      },
      { status: 502 },
    );
  }

  if (!upstream.ok) {
    const response =
      NextResponse.json(
        {
          authenticated: false,
        },
        { status: upstream.status },
      );

    if (upstream.status === 401) {
      clearMemberSessionCookies(
        response.cookies,
      );
    }

    return response;
  }

  const user =
    await upstream
      .json()
      .catch(() => null);

  const response =
    NextResponse.json({
      authenticated: true,
      user,
    });

  const remembered =
    cookieStore.get(
      MEMBER_REMEMBER_COOKIE,
    )?.value === "1";

  if (remembered) {
    /*
     * A remembered login is renewed on every visit, so a member who keeps
     * coming back stays signed in. The API moves the session's own end date
     * forward in the same way.
     */
    setMemberSessionCookies(
      response.cookies,
      token,
      true,
    );
  } else if (
    request.nextUrl.searchParams.get(
      "upgradeLegacy",
    ) === "1"
  ) {
    /*
     * Only reissue when the browser has a cookie but no local session marker.
     * This upgrades old JavaScript-readable cookies to HttpOnly without
     * changing the persistence of normal new login sessions.
     */
    response.cookies.set(
      MEMBER_SESSION_COOKIE,
      token,
      {
        httpOnly: true,
        secure:
          process.env.NODE_ENV ===
          "production",
        sameSite: "lax",
        path: "/",
      },
    );
  }

  response.headers.set(
    "Cache-Control",
    "no-store",
  );

  return response;
}
