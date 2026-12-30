import Redis from "ioredis";

import { RedisThrottlerStorage, sharedThrottlerStorage } from "./redis-throttler.storage";

/*
 * The Redis tests need a Redis server and run only when REDIS_TEST_URL is
 * set (the Checks workflow starts one). The fallback tests always run.
 */
const url = process.env.REDIS_TEST_URL;
const withRedis = url ? describe : describe.skip;

describe("rate limits when Redis is not in use or not answering", () => {
  it("counts in memory when no Redis address is configured", () => {
    expect(sharedThrottlerStorage("")).toBeUndefined();
    expect(sharedThrottlerStorage("   ")).toBeUndefined();
  });

  it("keeps counting, in memory, when Redis does not answer", async () => {
    const broken = { eval: async () => { throw new Error("connection refused"); } };
    const storage = new RedisThrottlerStorage(broken);
    (storage as any).logger = { warn: () => undefined };

    const hits = [];
    for (let attempt = 0; attempt < 4; attempt += 1) hits.push(await storage.increment("1.2.3.4", 60_000, 3, 60_000, "default"));

    expect(hits.map((hit) => hit.totalHits)).toEqual([1, 2, 3, 4]);
    expect(hits.map((hit) => hit.isBlocked)).toEqual([false, false, false, true]);
  });

  it("logs the outage once a minute, not once per request", async () => {
    const storage = new RedisThrottlerStorage({ eval: async () => { throw new Error("down"); } });
    const warnings: string[] = [];
    (storage as any).logger = { warn: (line: string) => warnings.push(line) };
    for (let attempt = 0; attempt < 20; attempt += 1) await storage.increment("k", 60_000, 100, 60_000, "default");
    expect(warnings).toHaveLength(1);
  });
});

withRedis("rate limits shared through Redis", () => {
  let redis: Redis;
  const prefix = `bn:test:${process.pid}:${Date.now()}`;
  // Two copies of the API, each with its own connection, sharing one count.
  const connections: Redis[] = [];
  const copy = () => {
    const connection = redis.duplicate();
    connections.push(connection);
    return new RedisThrottlerStorage(connection, prefix);
  };
  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  beforeAll(() => { redis = new Redis(url!); });
  afterAll(async () => {
    const keys = await redis.keys(`${prefix}:*`);
    if (keys.length) await redis.del(...keys);
    // Every connection is closed, or the test run never exits.
    await Promise.all(connections.map((connection) => connection.quit()));
    await redis.quit();
  });

  it("two copies of the API count against the same number", async () => {
    const first = copy();
    const second = copy();
    const hits = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      hits.push(await (attempt % 2 ? second : first).increment("visitor-a", 60_000, 5, 60_000, "default"));
    }
    expect(hits.map((hit) => hit.totalHits)).toEqual([1, 2, 3, 4, 5, 6]);
    // Five are allowed in total, however the requests were spread.
    expect(hits.map((hit) => hit.isBlocked)).toEqual([false, false, false, false, false, true]);
    expect(hits[0].timeToExpire).toBeGreaterThan(55);
    expect(hits[0].timeToExpire).toBeLessThanOrEqual(60);
  });

  it("keeps separate counts per visitor and per limit", async () => {
    const storage = copy();
    await storage.increment("visitor-b", 60_000, 5, 60_000, "default");
    await storage.increment("visitor-b", 60_000, 5, 60_000, "default");
    expect((await storage.increment("visitor-c", 60_000, 5, 60_000, "default")).totalHits).toBe(1);
    expect((await storage.increment("visitor-b", 900_000, 10, 900_000, "loginAccount")).totalHits).toBe(1);
  });

  it("exactly the limit gets through when 50 requests arrive at once on several copies", async () => {
    const copies = [copy(), copy(), copy()];
    const hits = await Promise.all(
      Array.from({ length: 50 }, (_, index) => copies[index % 3].increment("visitor-burst", 60_000, 10, 60_000, "default")),
    );
    expect(hits.filter((hit) => !hit.isBlocked)).toHaveLength(10);
    expect(Math.max(...hits.map((hit) => hit.totalHits))).toBe(50);
  });

  it("stays blocked for the block time, then starts a fresh count", async () => {
    const storage = copy();
    for (let attempt = 0; attempt < 3; attempt += 1) await storage.increment("visitor-d", 300, 2, 600, "default");
    const blocked = await storage.increment("visitor-d", 300, 2, 600, "default");
    expect(blocked.isBlocked).toBe(true);
    expect(blocked.timeToBlockExpire).toBe(1);

    // The counting window (300 ms) has passed, but the block (600 ms) has not.
    await pause(400);
    expect((await storage.increment("visitor-d", 300, 2, 600, "default")).isBlocked).toBe(true);

    await pause(700);
    const fresh = await storage.increment("visitor-d", 300, 2, 600, "default");
    expect(fresh.totalHits).toBe(1);
    expect(fresh.isBlocked).toBe(false);
  });
});
