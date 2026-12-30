/*
  Maintenance mode (Admin > Settings > Maintenance Mode).

  While it is on, the API answers 503 to visitors and members. Admins and
  owners keep full access so they can finish the work and switch it off, and a
  short list of routes stays open for everyone:

    - signing in and out, so an admin can get in;
    - the public settings, which is how the website learns that maintenance
      is on, plus branding and site pages for the maintenance screen;
    - Paystack's webhook and return address, and the check the "payment
      received" page makes, so a payment that was already in flight when
      maintenance started is still recorded and confirmed to the customer;
    - the admin routes, which have their own sign-in and permission checks;
    - cover images, health checks and the API reference.
*/

export const MAINTENANCE_MESSAGE =
  "Business Nuggets is down for maintenance. Please check back shortly.";

/** Seconds a browser or crawler is asked to wait before trying again. */
export const MAINTENANCE_RETRY_AFTER_SECONDS = 600;

const OPEN_PREFIXES = [
  "/auth",
  "/admin",
  "/admin-imports",
  "/settings",
  "/callback",
  "/health",
  "/docs",
  "/r2-image",
  "/r2-images",
];

function underPrefix(path: string, prefix: string) {
  return path === prefix || path.startsWith(`${prefix}/`);
}

/** True for a route that keeps working for everyone during maintenance. */
export function openDuringMaintenance(method: string, rawPath: string): boolean {
  const path = (rawPath.split("?")[0].replace(/\/+$/, "") || "/").toLowerCase();
  const verb = method.toUpperCase();

  // Preflight requests carry no credentials; the real request is checked.
  if (verb === "OPTIONS") return true;
  if (path === "/") return true;
  if (verb === "POST" && path === "/payments/webhook") return true;
  // The payment return page confirms a payment that has already been made.
  if (verb === "GET" && path.startsWith("/payments/verify/")) return true;

  return OPEN_PREFIXES.some((prefix) => underPrefix(path, prefix));
}
