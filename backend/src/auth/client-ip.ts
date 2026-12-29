import { createHmac, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";

/**
 * Login, registration and every signed-in or server-rendered call reach this
 * API from the website's server, so `request.ip` is that server's address and
 * not the visitor's. The website therefore forwards the visitor's IP in
 * `x-bn-client-ip`, signed with the shared ADMIN_PROXY_SECRET (the same
 * headers the admin proxy already sends for the IP allow-list).
 *
 * An unsigned or wrongly signed header is ignored, so a caller cannot choose
 * its own rate-limit identity. Without the secret this falls back to
 * `request.ip`, which is the previous behaviour.
 */
type RequestLike = {
  ip?: string;
  headers?: Record<string, unknown>;
  socket?: { remoteAddress?: string };
};

function normalizeIp(ip?: string) {
  if (!ip) return "";
  return ip.startsWith("::ffff:") ? ip.slice("::ffff:".length) : ip;
}

function header(request: RequestLike, name: string) {
  const value = request.headers?.[name];
  return String(Array.isArray(value) ? value[0] ?? "" : value ?? "").trim();
}

/** The visitor's IP as vouched for by the website's server, or "" when there is no valid signature. */
export function signedProxyClientIp(request: RequestLike): string {
  const secret = process.env.ADMIN_PROXY_SECRET;
  if (!secret) return "";

  const rawIp = header(request, "x-bn-client-ip");
  const signature = header(request, "x-bn-client-ip-signature");
  if (!rawIp || !signature || isIP(normalizeIp(rawIp)) === 0) return "";

  const expected = createHmac("sha256", secret).update(rawIp).digest("hex");
  const supplied = Buffer.from(signature, "utf8");
  const wanted = Buffer.from(expected, "utf8");
  if (supplied.length !== wanted.length || !timingSafeEqual(supplied, wanted)) return "";

  return normalizeIp(rawIp);
}

/** Best available visitor IP: the signed forwarded one, otherwise the direct caller's. */
export function clientIp(request: RequestLike): string {
  return signedProxyClientIp(request) || normalizeIp(request.ip ?? request.socket?.remoteAddress) || "unknown";
}

/** Tracker for the per-account login limit. Empty input still gets a bucket so it cannot bypass the limit. */
export function loginAccountTracker(request: { body?: { email?: unknown } }): string {
  const email = typeof request.body?.email === "string" ? request.body.email.trim().toLowerCase().slice(0, 254) : "";
  return `login-account:${email}`;
}
