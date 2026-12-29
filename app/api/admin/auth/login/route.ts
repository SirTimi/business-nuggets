import {
  NextRequest,
  NextResponse,
} from "next/server";

import { API_URL } from "@/lib/api";
import { visitorHeaders } from "@/lib/client-ip";
import {
  ADMIN_BROWSER_SESSION_MARKER,
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_MAX_AGE_SECONDS,
  isAdminUser,
} from "@/lib/admin-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";


function sameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");

  const allowedOrigins = new Set([
    request.nextUrl.origin,
    "https://businessnuggets.com.ng",
  ]);

  return !origin || allowedOrigins.has(origin);
}


export async function POST(
  request: NextRequest,
) {
  if (!sameOrigin(request)) {
    return NextResponse.json(
      {
        message:
          "Cross-origin request rejected",
      },
      {
        status: 403,
      },
    );
  }

  let body: Record<
    string,
    unknown
  >;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        message:
          "Invalid request body",
      },
      {
        status: 400,
      },
    );
  }

  const keepSignedIn =
    body.keepSignedIn === true;

  const upstreamBody = {
    ...body,
  };

  delete upstreamBody.keepSignedIn;
  delete upstreamBody.legacyBridge;

  let upstream: Response;

  try {
    upstream = await fetch(
      `${API_URL}/auth/login`,
      {
        method: "POST",
        headers: {
          // The visitor's signed IP and user agent, so the API can rate-limit
          // and record this visitor instead of this web server.
          ...visitorHeaders(
            request.headers,
          ),
          "Content-Type":
            "application/json",
          Accept:
            "application/json",
        },
        body: JSON.stringify(
          upstreamBody,
        ),
        cache: "no-store",
      },
    );
  } catch {
    return NextResponse.json(
      {
        message:
          "Authentication service temporarily unavailable",
      },
      {
        status: 502,
      },
    );
  }

  const data =
    await upstream
      .json()
      .catch(() => ({
        message:
          "Authentication failed",
      }));

  if (!upstream.ok) {
    return NextResponse.json(
      data,
      {
        status:
          upstream.status,
      },
    );
  }

  const token =
    typeof data?.token ===
    "string"
      ? data.token
      : null;

  if (!token) {
    return NextResponse.json(
      data,
      {
        status:
          upstream.status,
      },
    );
  }

  if (!isAdminUser(data?.user)) {
    return NextResponse.json(
      {
        message:
          "This account does not have admin access.",
      },
      {
        status: 403,
      },
    );
  }

  const {
    token: _token,
    ...safeData
  } = data;

  const response =
    NextResponse.json({
      ...safeData,
      authenticated: true,
      token:
        ADMIN_BROWSER_SESSION_MARKER,
    });

  response.cookies.set(
    ADMIN_SESSION_COOKIE,
    token,
    {
      httpOnly: true,
      secure:
        process.env.NODE_ENV ===
        "production",
      sameSite: "lax",
      path: "/",
      ...(keepSignedIn
        ? {
            maxAge:
              ADMIN_SESSION_MAX_AGE_SECONDS,
          }
        : {}),
    },
  );

  response.headers.set(
    "Cache-Control",
    "no-store",
  );

  return response;
}
