import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";

import { AdminDeniedFilter } from "./admin-denied.filter";
import { AuditLogsService } from "./audit-logs.service";
import { shouldRecordDenied } from "./denied-attempts";

type Row = Record<string, any>;

const state = { created: [] as Row[], fail: false };

jest.mock("../prisma/db", () => ({
  db: {
    orm: {
      public: {
        AuditLog: {
          create: async (data: Row) => {
            if (state.fail) throw new Error("database down");
            state.created.push(data);
            return data;
          },
        },
      },
    },
  },
}));

beforeEach(() => { state.created = []; state.fail = false; });

describe("which refused requests are recorded", () => {
  it.each([
    ["GET", "/admin/users", 403, true],
    ["GET", "/admin/users", 403, false],
    ["DELETE", "/admin/nuggets/abc", 403, true],
    ["POST", "/admin-imports/topics/commit", 403, true],
    ["PATCH", "/admin/roles/admins/4", 403, true],
    ["PATCH", "/admin/settings/maintenance", 401, true],
    ["DELETE", "/Admin/Nuggets/abc?x=1", 401, true],
  ])("%s %s answered %i (token sent: %s) is recorded", (method, path, status, tokenSent) => {
    expect(shouldRecordDenied({ method, path, status, tokenSent })).toBe(true);
  });

  it.each([
    // An expired session loading admin pages.
    ["GET", "/admin/users", 401, true],
    // Scanners with no token at all.
    ["POST", "/admin/nuggets", 401, false],
    ["GET", "/admin", 401, false],
    // Not admin routes.
    ["POST", "/saved-nuggets", 401, true],
    ["GET", "/nuggets/some-slug", 403, true],
    ["GET", "/administrator", 403, true],
    // Not a refusal.
    ["POST", "/admin/nuggets", 400, true],
    ["POST", "/admin/nuggets", 404, true],
  ])("%s %s answered %i (token sent: %s) is not recorded", (method, path, status, tokenSent) => {
    expect(shouldRecordDenied({ method, path, status, tokenSent })).toBe(false);
  });
});

describe("AdminDeniedFilter", () => {
  const passedOn: unknown[] = [];
  let original: typeof BaseExceptionFilter.prototype.catch;

  beforeAll(() => {
    original = BaseExceptionFilter.prototype.catch;
    BaseExceptionFilter.prototype.catch = function (exception: unknown) { passedOn.push(exception); };
  });
  afterAll(() => { BaseExceptionFilter.prototype.catch = original; });
  beforeEach(() => { passedOn.length = 0; });

  const filter = () => new AdminDeniedFilter(new AuditLogsService());
  const host = (request: Row) =>
    ({ getType: () => "http", switchToHttp: () => ({ getRequest: () => request }) }) as any;
  const settle = () => new Promise((resolve) => setImmediate(resolve));

  it("records who was refused, what they tried and from where, then lets the refusal through unchanged", async () => {
    const refusal = new ForbiddenException("You do not have permission");
    filter().catch(refusal, host({
      method: "DELETE",
      originalUrl: "/admin/nuggets/abc?confirm=1",
      headers: { authorization: "Bearer token" },
      user: { sub: 7, email: "editor@example.com" },
      ip: "203.0.113.9",
    }));
    await settle();

    expect(state.created).toEqual([
      expect.objectContaining({
        adminId: 7,
        adminEmail: "editor@example.com",
        action: "Denied: not allowed",
        method: "DELETE",
        path: "/admin/nuggets/abc",
        result: "denied",
        ipAddress: "203.0.113.9",
      }),
    ]);
    expect(passedOn).toEqual([refusal]);
  });

  it("records a refused change from a session that is no longer valid, without a name", async () => {
    filter().catch(new UnauthorizedException("Session has expired"), host({
      method: "PATCH",
      originalUrl: "/admin/settings/maintenance",
      headers: { authorization: "Bearer stale" },
      ip: "198.51.100.4",
    }));
    await settle();

    expect(state.created).toEqual([
      expect.objectContaining({ adminId: null, adminEmail: null, action: "Denied: session not valid", result: "denied", ipAddress: "198.51.100.4" }),
    ]);
  });

  it("writes nothing for refusals outside the admin area or with no token, and still passes them on", async () => {
    const member = new UnauthorizedException();
    const scanner = new UnauthorizedException();
    filter().catch(member, host({ method: "POST", originalUrl: "/saved-nuggets", headers: { authorization: "Bearer x" } }));
    filter().catch(scanner, host({ method: "POST", originalUrl: "/admin/nuggets", headers: {} }));
    await settle();

    expect(state.created).toEqual([]);
    expect(passedOn).toEqual([member, scanner]);
  });

  it("still returns the refusal when the audit log cannot be written", async () => {
    state.fail = true;
    const errors = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const refusal = new ForbiddenException();
    expect(() => filter().catch(refusal, host({ method: "GET", originalUrl: "/admin/users", headers: {} }))).not.toThrow();
    await settle();
    expect(passedOn).toEqual([refusal]);
    errors.mockRestore();
  });

  it("writes one row, not two, when the refusal comes from inside a controller", async () => {
    const { AdminAuditInterceptor } = await import("./admin-audit.interceptor");
    const { lastValueFrom, throwError } = await import("rxjs");
    const logs = new AuditLogsService();
    const request: Row = {
      method: "PATCH",
      originalUrl: "/admin/roles/admins/1",
      headers: { authorization: "Bearer token" },
      user: { sub: 1, email: "owner@example.com" },
      body: {},
      ip: "203.0.113.9",
    };
    const refusal = new ForbiddenException("You cannot change your own role");

    // The interceptor sees the error first, then the filter.
    const context = { switchToHttp: () => ({ getRequest: () => request }) } as any;
    await expect(
      lastValueFrom(new AdminAuditInterceptor(logs).intercept(context, { handle: () => throwError(() => refusal) })),
    ).rejects.toBe(refusal);
    new AdminDeniedFilter(logs).catch(refusal, host(request));
    await settle();

    expect(state.created).toHaveLength(1);
    expect(state.created[0]).toMatchObject({ adminId: 1, result: "denied", ipAddress: "203.0.113.9" });
    expect(passedOn).toEqual([refusal]);
  });

  it("keeps 'failed' for an allowed action that did not complete", async () => {
    const { AdminAuditInterceptor } = await import("./admin-audit.interceptor");
    const { BadRequestException } = await import("@nestjs/common");
    const { lastValueFrom, throwError } = await import("rxjs");
    const request: Row = { method: "POST", originalUrl: "/admin/nuggets", headers: {}, user: { sub: 1, email: "owner@example.com" }, body: {} };
    const context = { switchToHttp: () => ({ getRequest: () => request }) } as any;
    await expect(
      lastValueFrom(new AdminAuditInterceptor(new AuditLogsService()).intercept(context, { handle: () => throwError(() => new BadRequestException("Title is required")) })),
    ).rejects.toThrow("Title is required");
    await settle();

    expect(state.created).toHaveLength(1);
    expect(state.created[0].result).toBe("failed");
  });

  it("stores no address when none is known", async () => {
    filter().catch(new ForbiddenException(), host({ method: "GET", originalUrl: "/admin/users", headers: {} }));
    await settle();
    expect(state.created[0].ipAddress).toBeNull();
  });
});
