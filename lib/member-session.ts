export const MEMBER_SESSION_COOKIE =
  "bn_member_token";

export const MEMBER_BROWSER_SESSION_MARKER =
  "bn_member_http_only_session";

/*
 * How long a "Remember me" login is kept by the browser. The API ends a
 * member's session after 30 days without a visit, and every visit moves both
 * that date and this cookie 30 days ahead, so a member who keeps coming back
 * stays signed in.
 */
export const MEMBER_SESSION_MAX_AGE_SECONDS =
  30 * 24 * 60 * 60;

/*
 * Set next to the session cookie when the member asked to be remembered. A
 * browser never sends a cookie's expiry back, so this is how the session
 * check knows the cookie should be renewed rather than left to end when the
 * browser closes. It holds no secret.
 */
export const MEMBER_REMEMBER_COOKIE =
  "bn_member_remember";

type CookieWriter = {
  set(name: string, value: string, options: Record<string, unknown>): unknown;
};

function cookieOptions(maxAge?: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    ...(maxAge === undefined ? {} : { maxAge }),
  };
}

/**
 * Signs the browser in. With `remember`, the login is kept for 30 days and
 * renewed on every visit; without it, it ends when the browser closes.
 */
export function setMemberSessionCookies(
  cookies: CookieWriter,
  token: string,
  remember: boolean,
) {
  if (remember) {
    cookies.set(MEMBER_SESSION_COOKIE, token, cookieOptions(MEMBER_SESSION_MAX_AGE_SECONDS));
    cookies.set(MEMBER_REMEMBER_COOKIE, "1", cookieOptions(MEMBER_SESSION_MAX_AGE_SECONDS));
    return;
  }

  cookies.set(MEMBER_SESSION_COOKIE, token, cookieOptions());
  cookies.set(MEMBER_REMEMBER_COOKIE, "", cookieOptions(0));
}

/** Signs the browser out. */
export function clearMemberSessionCookies(cookies: CookieWriter) {
  cookies.set(MEMBER_SESSION_COOKIE, "", cookieOptions(0));
  cookies.set(MEMBER_REMEMBER_COOKIE, "", cookieOptions(0));
}
