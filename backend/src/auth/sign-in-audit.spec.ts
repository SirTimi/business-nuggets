import { UnauthorizedException } from "@nestjs/common";

import { AuthController } from "./auth.controller";
import { AuthService, TWO_FACTOR_CODE_REQUIRED } from "./auth.service";

type Row = Record<string, any>;

const settle = () => new Promise((resolve) => setImmediate(resolve));

describe("sign-ins in the audit log", () => {
  const logs: Row[] = [];
  const users: Record<string, Row> = {
    "owner@example.com": { id: 1, email: "owner@example.com", role: "owner" },
    "editor@example.com": { id: 2, email: "editor@example.com", role: "admin" },
    "member@example.com": { id: 3, email: "member@example.com", role: "user" },
  };

  const service = (login: (email: string) => Promise<Row>) => {
    const auth = new AuthService(
      { findByEmail: async (email: string) => users[email.trim().toLowerCase()] ?? null } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      { createLog: async (row: Row) => { logs.push(row); } } as any,
    );
    (auth as any).login = login;
    return auth;
  };
  const controller = (login: (email: string) => Promise<Row>) =>
    new AuthController(service(login), {} as any, {} as any);
  const request = { headers: { "user-agent": "Mozilla/5.0" }, ip: "203.0.113.9" };

  beforeEach(() => { logs.length = 0; });

  it("records an admin or owner signing in, with their address", async () => {
    const signIn = controller(async (email) => ({ token: "t", user: users[email] }));
    await signIn.login({ email: "owner@example.com", password: "x" } as any, request);
    await signIn.login({ email: "Editor@Example.com", password: "x" } as any, request);
    await settle();

    expect(logs).toEqual([
      expect.objectContaining({ adminId: 1, adminEmail: "owner@example.com", action: "Signed in", result: "success", path: "/auth/login", ipAddress: "203.0.113.9" }),
      expect.objectContaining({ adminId: 2, adminEmail: "editor@example.com", action: "Signed in", result: "success" }),
    ]);
  });

  it("records a failed sign-in to an admin account and still returns the error", async () => {
    const refuse = controller(async () => { throw new UnauthorizedException("Invalid email or password"); });
    await expect(refuse.login({ email: "owner@example.com", password: "wrong" } as any, request)).rejects.toThrow("Invalid email or password");
    await settle();

    expect(logs).toEqual([
      expect.objectContaining({ adminId: 1, action: "Failed sign-in", result: "failed", ipAddress: "203.0.113.9" }),
    ]);
  });

  it("does not count the 2FA prompt as a failure, but does count a wrong code", async () => {
    const prompt = controller(async () => { throw new UnauthorizedException(TWO_FACTOR_CODE_REQUIRED); });
    await expect(prompt.login({ email: "owner@example.com", password: "right" } as any, request)).rejects.toThrow(TWO_FACTOR_CODE_REQUIRED);
    await settle();
    expect(logs).toEqual([]);

    const wrongCode = controller(async () => { throw new UnauthorizedException("Invalid two-factor authentication code"); });
    await expect(wrongCode.login({ email: "owner@example.com", password: "right", twoFactorToken: "000000" } as any, request)).rejects.toThrow();
    await settle();
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ action: "Failed sign-in", result: "failed" });
  });

  it("writes nothing for members or for emails with no account", async () => {
    const ok = controller(async (email) => ({ token: "t", user: users[email] }));
    await ok.login({ email: "member@example.com", password: "x" } as any, request);
    const refuse = controller(async () => { throw new UnauthorizedException("Invalid email or password"); });
    await expect(refuse.login({ email: "member@example.com", password: "wrong" } as any, request)).rejects.toThrow();
    await expect(refuse.login({ email: "nobody@example.com", password: "wrong" } as any, request)).rejects.toThrow();
    await settle();
    expect(logs).toEqual([]);
  });

  it("does not record a sign-in before a token is issued", async () => {
    const setup = controller(async () => ({ requiresTwoFactorSetup: true }));
    await setup.login({ email: "owner@example.com", password: "x" } as any, request);
    await settle();
    expect(logs).toEqual([]);
  });

  it("never lets an audit failure break a sign-in", async () => {
    const auth = new AuthService(
      { findByEmail: async () => { throw new Error("database down"); } } as any,
      {} as any, {} as any, {} as any, {} as any,
      { createLog: async () => { throw new Error("database down"); } } as any,
    );
    await expect(auth.recordAdminSignIn("owner@example.com", "success", "203.0.113.9")).resolves.toBeUndefined();
  });
});
