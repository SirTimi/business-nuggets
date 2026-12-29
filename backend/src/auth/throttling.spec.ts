import "reflect-metadata";
import { createHmac } from "node:crypto";
import { Body, Controller, Get, Post, type INestApplication } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { Throttle, ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import request from "supertest";

import { throttlerOptions } from "./throttling";

const secret = "test-proxy-secret";

@Controller()
class ProbeController {
  // Same decorator as the real login route.
  @Post("auth/login")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  login(@Body() _body: unknown) {
    return { ok: true };
  }

  @Get("nuggets")
  list() {
    return { ok: true };
  }
}

function visitor(ip: string) {
  return {
    "x-bn-client-ip": ip,
    "x-bn-client-ip-signature": createHmac("sha256", secret).update(ip).digest("hex"),
  };
}

describe("rate limits follow the visitor, not the web server", () => {
  let app: INestApplication;
  const previous = process.env.ADMIN_PROXY_SECRET;

  beforeEach(async () => {
    process.env.ADMIN_PROXY_SECRET = secret;
    const moduleRef = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot(throttlerOptions)],
      controllers: [ProbeController],
      providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    if (previous === undefined) delete process.env.ADMIN_PROXY_SECRET;
    else process.env.ADMIN_PROXY_SECRET = previous;
  });

  const login = (ip: string, email: string) =>
    request(app.getHttpServer()).post("/auth/login").set(visitor(ip)).send({ email, password: "password123" });

  it("gives each visitor an own login bucket although all arrive from one server", async () => {
    for (let attempt = 1; attempt <= 5; attempt++) {
      expect((await login("203.0.113.1", `first-${attempt}@example.com`)).status).toBe(201);
    }
    expect((await login("203.0.113.1", "first-6@example.com")).status).toBe(429);
    // A different visitor behind the same web server is not affected.
    expect((await login("203.0.113.2", "second@example.com")).status).toBe(201);
  });

  it("stops attempts on one account that are spread across many IPs", async () => {
    for (let attempt = 1; attempt <= 10; attempt++) {
      expect((await login(`198.51.100.${attempt}`, "Victim@Example.com")).status).toBe(201);
    }
    expect((await login("198.51.100.200", "victim@example.com")).status).toBe(429);
    // Another account from that same new IP still works.
    expect((await login("198.51.100.200", "someone-else@example.com")).status).toBe(201);
  });

  it("does not apply the account limit to other routes and ignores unsigned IP headers", async () => {
    for (let attempt = 1; attempt <= 20; attempt++) {
      expect((await request(app.getHttpServer()).get("/nuggets").set(visitor("203.0.113.9"))).status).toBe(200);
    }
    // Unsigned headers cannot be used to obtain a fresh bucket: all five share the direct caller's.
    for (let attempt = 1; attempt <= 5; attempt++) {
      const response = await request(app.getHttpServer()).post("/auth/login")
        .set("x-bn-client-ip", `192.0.2.${attempt}`).send({ email: `spoof-${attempt}@example.com`, password: "password123" });
      expect(response.status).toBe(201);
    }
    const blocked = await request(app.getHttpServer()).post("/auth/login")
      .set("x-bn-client-ip", "192.0.2.99").send({ email: "spoof-6@example.com", password: "password123" });
    expect(blocked.status).toBe(429);
  });
});
