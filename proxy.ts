import { NextResponse, type NextRequest } from "next/server";

import {
  MAINTENANCE_PAGE,
  MAINTENANCE_RETRY_AFTER_SECONDS,
  exemptFromMaintenance,
  maintenanceIsOn,
} from "@/lib/maintenance";

/*
 * Runs before every page. Its one job is maintenance mode: when the switch in
 * Admin > Settings is on, visitors and members get the maintenance screen
 * and admins keep their panel. See lib/maintenance.ts.
 *
 * The switch is read from the API's public settings and kept for 20 seconds.
 * A page request never waits for that read once a first answer is known, and
 * if the API cannot be reached the site carries on as normal.
 */

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "https://business-nuggets-api-r2625lsipq-ew.a.run.app"
).replace(/\/$/, "");

const FRESH_FOR_MS = 20_000;

let known: { on: boolean; at: number } | undefined;
let reading: Promise<boolean> | undefined;

function readSwitch(): Promise<boolean> {
  reading ??= fetch(`${API_URL}/settings/public`, {
    cache: "no-store",
    signal: AbortSignal.timeout(2500),
  })
    .then(async (response) => {
      if (!response.ok) throw new Error(`Settings answered ${response.status}`);
      const on = maintenanceIsOn(await response.json());
      known = { on, at: Date.now() };
      return on;
    })
    .catch(() => {
      // Unknown: keep the last answer, or carry on as normal if there is none.
      known = { on: known?.on ?? false, at: Date.now() };
      return known.on;
    })
    .finally(() => {
      reading = undefined;
    });

  return reading;
}

async function maintenanceOn(): Promise<boolean> {
  if (!known) return readSwitch();
  if (Date.now() - known.at > FRESH_FOR_MS) void readSwitch();
  return known.on;
}

export async function proxy(request: NextRequest) {
  if (exemptFromMaintenance(request.nextUrl.pathname)) return NextResponse.next();

  let on = false;
  try {
    on = await maintenanceOn();
  } catch {
    on = false;
  }
  if (!on) return NextResponse.next();

  return new NextResponse(MAINTENANCE_PAGE, {
    status: 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Retry-After": String(MAINTENANCE_RETRY_AFTER_SECONDS),
      "Cache-Control": "no-store",
    },
  });
}

export const config = {
  // Pages only: not the admin panel, the site's /api routes, build assets or
  // files such as images and icons.
  matcher: ["/((?!admin(?:/|$)|api(?:/|$)|_next/|.*\\.[a-zA-Z0-9]+$).*)"],
};
