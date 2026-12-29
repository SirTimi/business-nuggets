import { createHmac } from "node:crypto";
import { clientIp, loginAccountTracker, signedProxyClientIp } from "./client-ip";

const secret = "test-proxy-secret";
const sign = (ip: string, key = secret) => createHmac("sha256", key).update(ip).digest("hex");
const forwarded = (ip: string, signature = sign(ip)) => ({
  ip: "10.0.0.9",
  headers: { "x-bn-client-ip": ip, "x-bn-client-ip-signature": signature },
});

describe("visitor IP forwarded by the website server", () => {
  const previous = process.env.ADMIN_PROXY_SECRET;
  beforeEach(() => {
    process.env.ADMIN_PROXY_SECRET = secret;
  });
  afterAll(() => {
    if (previous === undefined) delete process.env.ADMIN_PROXY_SECRET;
    else process.env.ADMIN_PROXY_SECRET = previous;
  });

  it("uses a correctly signed visitor IP instead of the web server's", () => {
    expect(clientIp(forwarded("203.0.113.7"))).toBe("203.0.113.7");
    expect(clientIp(forwarded("::ffff:203.0.113.7"))).toBe("203.0.113.7");
    expect(clientIp(forwarded("2001:db8::1"))).toBe("2001:db8::1");
  });

  it("ignores unsigned, wrongly signed and non-IP values so callers cannot pick their own bucket", () => {
    expect(clientIp({ ip: "10.0.0.9", headers: { "x-bn-client-ip": "203.0.113.7" } })).toBe("10.0.0.9");
    expect(clientIp(forwarded("203.0.113.7", sign("203.0.113.7", "attacker-secret")))).toBe("10.0.0.9");
    expect(clientIp(forwarded("203.0.113.7", sign("198.51.100.1")))).toBe("10.0.0.9");
    expect(signedProxyClientIp(forwarded("not-an-ip"))).toBe("");
  });

  it("falls back to the direct caller when no secret is configured", () => {
    delete process.env.ADMIN_PROXY_SECRET;
    expect(clientIp(forwarded("203.0.113.7"))).toBe("10.0.0.9");
    expect(clientIp({ ip: "::ffff:192.0.2.4" })).toBe("192.0.2.4");
    expect(clientIp({})).toBe("unknown");
  });
});

describe("per-account login tracker", () => {
  it("is the same for one email however it is typed", () => {
    expect(loginAccountTracker({ body: { email: "  Timi@Example.com " } })).toBe("login-account:timi@example.com");
    expect(loginAccountTracker({ body: { email: "timi@example.com" } })).toBe("login-account:timi@example.com");
  });
  it("still returns a bucket for a missing or malformed email", () => {
    expect(loginAccountTracker({})).toBe("login-account:");
    expect(loginAccountTracker({ body: { email: { $ne: "" } } })).toBe("login-account:");
  });
});
