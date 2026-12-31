import { SITE_URL } from "@/lib/site-url";

type OriginRequest = {
  headers: { get(name: string): string | null };
  nextUrl: { origin: string; protocol: string };
};

/**
 * Whether a request was sent by one of this site's own pages, judged by the
 * Origin header the browser attaches.
 *
 * `request.nextUrl.origin` cannot answer this by itself. In the production
 * container the server is started with `-H 0.0.0.0 -p 8080`, so that value is
 * "https://0.0.0.0:8080", which no browser ever sends. Checks that compared
 * against it alone rejected every sign-out, payment, comment, save and follow
 * on the live site.
 *
 * The address the visitor actually used arrives in the Host header (or
 * X-Forwarded-Host when another proxy sits in front). A page on another site
 * cannot make a visitor's browser lie about either: Host is set by the browser,
 * and adding X-Forwarded-Host from a script needs a permission this site never
 * gives. So "Origin names the same host this request was addressed to" is the
 * same-origin test.
 *
 * A request with no Origin header is allowed, as before: browsers attach one to
 * every cross-site request that can change something.
 */
export function sentFromThisSite(request: OriginRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;

  if (origin === request.nextUrl.origin || origin === siteOrigin()) return true;

  const scheme = (request.headers.get("x-forwarded-proto") ?? "").split(",")[0].trim()
    || request.nextUrl.protocol.replace(/:$/, "");

  for (const name of ["x-forwarded-host", "host"]) {
    const host = (request.headers.get(name) ?? "").split(",")[0].trim().toLowerCase();
    if (host && origin.toLowerCase() === `${scheme}://${host}`) return true;
  }

  return false;
}

function siteOrigin() {
  try {
    return new URL(SITE_URL).origin;
  } catch {
    return "";
  }
}
