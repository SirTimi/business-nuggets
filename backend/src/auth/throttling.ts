import type { ThrottlerModuleOptions } from "@nestjs/throttler";

import { clientIp, loginAccountTracker } from "./client-ip";
import { sharedThrottlerStorage } from "./redis-throttler.storage";

/**
 * Rate limits are counted per visitor, not per web server: the website
 * forwards the visitor's IP in a signed header (see client-ip.ts).
 *
 * Route-level @Throttle({ default: ... }) decorators keep working and only
 * tighten the per-visitor limit for that route.
 */
export const throttlerOptions: ThrottlerModuleOptions = {
  getTracker: (request) => clientIp(request),

  // Counted in Redis when REDIS_URL is set, so every copy of the API shares
  // one count; in memory otherwise (redis-throttler.storage.ts).
  storage: sharedThrottlerStorage(),

  throttlers: [
    {
      ttl: 60_000,
      limit: 100,
    },

    // Per-account login limit, so one email cannot be brute-forced from many IPs.
    {
      name: "loginAccount",
      ttl: 15 * 60_000,
      limit: 10,
      skipIf: (context) => {
        const request = context.switchToHttp().getRequest();

        return !(request.method === "POST" && request.path === "/auth/login");
      },
      getTracker: (request) => loginAccountTracker(request),
    },
  ],
};
