import { Logger } from "@nestjs/common";
import { ThrottlerStorageService, type ThrottlerStorage } from "@nestjs/throttler";
import Redis from "ioredis";

/*
  Rate-limit counters kept in Redis, so every running copy of the API counts
  against the same number.

  Without this each copy keeps its own count in memory. When Cloud Run starts
  a second or third copy under load, a visitor's requests are spread across
  them and the real limit becomes two or three times what is configured: the
  5-a-minute login limit lets 10 or 15 through.

  Set REDIS_URL to switch it on (redis://host:6379 or rediss://... for TLS).
  With REDIS_URL unset the API counts in memory, exactly as before.

  If Redis cannot be reached, the request is counted in memory on this copy
  instead. A rate limiter that is down must not take sign-in down with it.
*/

type Counted = { totalHits: number; timeToExpire: number; isBlocked: boolean; timeToBlockExpire: number };

/*
  One round trip, applied atomically by Redis:
    KEYS[1] the counter, KEYS[2] the "blocked" marker
    ARGV[1] window in ms, ARGV[2] limit, ARGV[3] block length in ms
  Returns { hits, ms left in the window, blocked 0/1, ms left blocked }.
*/
const COUNT_SCRIPT = `
local hits = redis.call('INCR', KEYS[1])
local left = redis.call('PTTL', KEYS[1])
if hits == 1 or left < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  left = tonumber(ARGV[1])
end
local blocked = redis.call('PTTL', KEYS[2])
if blocked > 0 then
  return { hits, left, 1, blocked }
end
if hits > tonumber(ARGV[2]) then
  redis.call('SET', KEYS[2], '1', 'PX', ARGV[3])
  return { hits, left, 1, tonumber(ARGV[3]) }
end
return { hits, left, 0, 0 }
`;

type RedisLike = {
  eval(script: string, keys: number, ...args: Array<string | number>): Promise<unknown>;
  on?(event: string, listener: (...args: unknown[]) => void): unknown;
};

export class RedisThrottlerStorage implements ThrottlerStorage {
  private readonly logger = new Logger(RedisThrottlerStorage.name);

  /** Used whenever Redis does not answer. */
  private readonly fallback = new ThrottlerStorageService();

  private lastWarning = 0;

  constructor(
    private readonly redis: RedisLike,
    private readonly prefix = "bn:throttle",
  ) {
    // Without a listener ioredis prints every connection error itself.
    this.redis.on?.("error", () => undefined);
  }

  async increment(key: string, ttl: number, limit: number, blockDuration: number, throttlerName: string): Promise<Counted> {
    const counter = `${this.prefix}:${throttlerName}:${key}`;

    try {
      const answer = (await this.redis.eval(
        COUNT_SCRIPT,
        2,
        counter,
        `${counter}:blocked`,
        Math.max(1, Math.trunc(ttl)),
        Math.max(0, Math.trunc(limit)),
        Math.max(1, Math.trunc(blockDuration || ttl)),
      )) as [number, number, number, number];

      return {
        totalHits: Number(answer[0]),
        timeToExpire: Math.ceil(Number(answer[1]) / 1000),
        isBlocked: Number(answer[2]) === 1,
        timeToBlockExpire: Math.ceil(Number(answer[3]) / 1000),
      };
    } catch (error) {
      this.warn(error);
      return this.fallback.increment(key, ttl, limit, blockDuration, throttlerName);
    }
  }

  /** At most one log line a minute while Redis is unreachable. */
  private warn(error: unknown) {
    const now = Date.now();
    if (now - this.lastWarning < 60_000) return;
    this.lastWarning = now;
    this.logger.warn(
      `Redis did not answer; counting rate limits in memory on this copy until it does. ${error instanceof Error ? error.message : ""}`.trim(),
    );
  }
}

/** The Redis-backed store when REDIS_URL is set, otherwise undefined (count in memory). */
export function sharedThrottlerStorage(url = process.env.REDIS_URL): ThrottlerStorage | undefined {
  const logger = new Logger("RateLimits");
  const address = (url ?? "").trim();

  if (!address) {
    // Said once at start-up, so the logs show which mode a deployment is in.
    if (process.env.NODE_ENV === "production") {
      logger.warn("REDIS_URL is not set: rate limits are counted in memory, separately on each running copy of the API.");
    }
    return undefined;
  }

  const client = new Redis(address, {
    // Fail fast: a slow Redis must not slow every request down.
    connectTimeout: 2_000,
    commandTimeout: 500,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    // Keep trying to reconnect in the background, backing off to 5 seconds.
    retryStrategy: (attempt) => Math.min(attempt * 200, 5_000),
  });

  // The address holds a password, so it is never written to the logs.
  client.once("ready", () => logger.log("Rate limits are shared through Redis."));

  return new RedisThrottlerStorage(client);
}
