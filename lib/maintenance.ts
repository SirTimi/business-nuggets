/*
 * Maintenance mode on the website (Admin > Settings > Maintenance Mode).
 *
 * While it is on, proxy.ts answers every page with the screen below and a
 * 503. The admin panel and the site's own /api routes are left alone, so an
 * admin can still sign in at /admin/login and switch it off. So is the page
 * Paystack sends a customer back to, so someone who was already paying when
 * maintenance started still sees their payment confirmed. The API enforces
 * the same rule for data (backend/src/app-settings/maintenance.guard.ts), so
 * this screen is the explanation, not the lock.
 */

/** Seconds a browser or crawler is asked to wait before trying again. */
export const MAINTENANCE_RETRY_AFTER_SECONDS = 600;

/** True for a path that keeps working during maintenance. */
export function exemptFromMaintenance(pathname: string): boolean {
  const path = pathname.toLowerCase();
  return (
    path === "/admin" || path.startsWith("/admin/") ||
    path === "/api" || path.startsWith("/api/") ||
    // Where Paystack returns a customer after paying.
    path === "/payment/callback" || path.startsWith("/payment/callback/")
  );
}

/** Reads the maintenance switch out of the API's public settings answer. */
export function maintenanceIsOn(publicSettings: unknown): boolean {
  return (
    typeof publicSettings === "object" &&
    publicSettings !== null &&
    (publicSettings as { maintenanceMode?: unknown }).maintenanceMode === true
  );
}

/** The whole maintenance screen. It needs nothing from the API or the app. */
export const MAINTENANCE_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Back shortly | Business Nuggets</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#080808;color:#f4efe8;font-family:Georgia,'Times New Roman',serif;padding:32px 24px}
  main{max-width:560px;text-align:center}
  img{width:200px;height:auto;margin-bottom:40px}
  .rule{width:56px;height:2px;background:#E28906;margin:0 auto 28px}
  h1{font-size:clamp(30px,6vw,42px);font-weight:400;line-height:1.15;margin:0 0 18px}
  p{font-family:system-ui,-apple-system,'Segoe UI',sans-serif;font-size:17px;line-height:1.65;color:#c9c2b8;margin:0 0 14px}
  small{display:block;margin-top:36px;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;font-size:13px;color:#8d867c}
</style>
</head>
<body>
<main>
  <img src="/images/business-nuggets-logo-336.webp" alt="Business Nuggets" width="336" height="189">
  <div class="rule"></div>
  <h1>We are making a few improvements.</h1>
  <p>Business Nuggets is briefly down for maintenance. Your account, saved Nuggets and membership are safe.</p>
  <p>Please check back in a little while.</p>
  <small>Nothing is wrong on your side. Refresh this page later to carry on where you left off.</small>
</main>
</body>
</html>
`;
