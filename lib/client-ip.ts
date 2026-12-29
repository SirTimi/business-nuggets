import { createHmac } from "crypto";
import { isIP } from "net";

/*
 * Server-only (route handlers and server components). Never import this from
 * a client component.
 *
 * Every login, registration, signed-in request and server-rendered page load
 * reaches the API from this web server. Without the headers below the API
 * sees one IP for all visitors, so they would share a single rate-limit
 * bucket and every session would be recorded with this server's details.
 */

/*
 * How many trusted proxies sit in front of this web server. Cloud Run and
 * Vercel each add exactly one, and that proxy appends the real visitor IP as
 * the LAST x-forwarded-for entry. Entries further left are supplied by the
 * visitor and must not be trusted. Raise WEB_TRUSTED_PROXY_HOPS only when a
 * load balancer is added in front (2 for a Google external load balancer).
 */
function trustedProxyHops() {
  const hops = Number.parseInt(process.env.WEB_TRUSTED_PROXY_HOPS ?? "1", 10);

  return Number.isInteger(hops) && hops > 0 ? hops : 1;
}

function normalizeIp(value: string) {
  const ip = value.trim();
  const unwrapped = ip.startsWith("::ffff:") ? ip.slice("::ffff:".length) : ip;

  return isIP(unwrapped) === 0 ? "" : unwrapped;
}

/** The visitor's IP as reported by the hosting platform's proxy, or "" when unknown. */
export function visitorIp(headers: Headers): string {
  const forwarded = (headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  const trusted = normalizeIp(forwarded[forwarded.length - trustedProxyHops()] ?? "");

  if (trusted || process.env.NODE_ENV === "production") {
    return trusted;
  }

  // Local development has no platform proxy.
  return normalizeIp(headers.get("x-real-ip") ?? "");
}

/**
 * Headers to add to a server-side API call made on a visitor's behalf: their
 * user agent, and their IP signed with the secret shared with the API
 * (ADMIN_PROXY_SECRET, the same value on both services). The API ignores an
 * unsigned IP, so without the secret it falls back to this server's address.
 */
export function visitorHeaders(headers: Headers): Record<string, string> {
  const forwarded: Record<string, string> = {};

  const userAgent = headers.get("user-agent");

  if (userAgent) {
    forwarded["User-Agent"] = userAgent;
  }

  const ip = visitorIp(headers);

  const proxySecret = process.env.ADMIN_PROXY_SECRET;

  if (ip && proxySecret) {
    forwarded["x-bn-client-ip"] = ip;

    forwarded["x-bn-client-ip-signature"] = createHmac("sha256", proxySecret).update(ip).digest("hex");
  }

  return forwarded;
}
