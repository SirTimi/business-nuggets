import { UnauthorizedException } from "@nestjs/common";
import { SessionsService } from "./sessions.service";

type Row = Record<string, any>;

const state = { session: {} as Row, sessionTimeoutMinutes: 30, writes: 0 };

jest.mock("../prisma/db", () => ({
  db: {
    orm: {
      public: {
        AppSettings: { all: async () => [{ sessionTimeoutMinutes: state.sessionTimeoutMinutes }] },
        UserSession: {
          where: () => ({
            first: async () => state.session,
            all: async () => [],
            update: async (data: Row) => { state.writes += 1; return Object.assign(state.session, data); },
          }),
          create: async (data: Row) => ({ id: 6, ...data }),
        },
      },
    },
  },
}));

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const service = () => new SessionsService({} as any);

beforeEach(() => {
  state.sessionTimeoutMinutes = 30;
  state.writes = 0;
  state.session = {
    id: 5, userId: 9, revokedAt: null,
    createdAt: hoursAgo(24),
    lastSeenAt: hoursAgo(6),
    expiresAt: new Date(Date.now() + 3 * 86_400_000).toISOString(),
  };
});

const daysFromNow = (iso: string) => (new Date(iso).getTime() - Date.now()) / 86_400_000;

describe("how long a login lasts", () => {
  it("moves a member's session 30 days ahead on each visit", async () => {
    // Three days were left; after this visit the member has 30 again.
    await service().validateSession(5, 9, "user");
    expect(daysFromNow(state.session.expiresAt)).toBeGreaterThan(29.9);
    expect(daysFromNow(state.session.expiresAt)).toBeLessThanOrEqual(30);
  });

  it("does not write to the session again within five minutes", async () => {
    state.session.lastSeenAt = hoursAgo(0.05);
    const before = { ...state.session };
    await service().validateSession(5, 9, "user");
    expect(state.writes).toBe(0);
    expect(state.session).toEqual(before);
  });

  it("signs a member out after 30 days away", async () => {
    state.session.lastSeenAt = hoursAgo(31 * 24);
    state.session.expiresAt = hoursAgo(24);
    await expect(service().validateSession(5, 9, "user")).rejects.toThrow("Session has expired");
  });

  it("never extends an admin session, and ends it seven days after signing in", async () => {
    state.session.lastSeenAt = hoursAgo(0.1);
    const expiry = state.session.expiresAt;
    await service().validateSession(5, 9, "admin");
    expect(state.session.expiresAt).toBe(expiry);

    // A member session that was extended, held by someone since promoted to admin.
    state.session.createdAt = hoursAgo(8 * 24);
    state.session.expiresAt = new Date(Date.now() + 20 * 86_400_000).toISOString();
    for (const role of ["admin", "owner"])
      await expect(service().validateSession(5, 9, role)).rejects.toThrow("Session has expired");
    // The same session is still fine for a member.
    await expect(service().validateSession(5, 9, "user")).resolves.toBeDefined();
  });

  it("starts a member on 30 days and an admin on seven", async () => {
    const member = await service().createSession(9, { userAgent: "Mozilla/5.0" }, "user");
    expect(daysFromNow(member.expiresAt)).toBeGreaterThan(29.9);
    const noRole = await service().createSession(9, { userAgent: "Mozilla/5.0" });
    expect(daysFromNow(noRole.expiresAt)).toBeGreaterThan(29.9);
    for (const role of ["admin", "owner"]) {
      const admin = await service().createSession(9, { userAgent: "Mozilla/5.0" }, role);
      expect(daysFromNow(admin.expiresAt)).toBeGreaterThan(6.9);
      expect(daysFromNow(admin.expiresAt)).toBeLessThanOrEqual(7);
    }
  });
});

describe("inactivity timeout", () => {
  it("keeps a member signed in after hours of inactivity and records the visit", async () => {
    const idleSince = state.session.lastSeenAt;
    await expect(service().validateSession(5, 9, "user")).resolves.toBeDefined();
    expect(state.session.revokedAt).toBeNull();
    expect(state.session.lastSeenAt).not.toBe(idleSince);
  });

  it("still signs an idle admin or owner out", async () => {
    for (const role of ["admin", "owner"]) {
      state.session.revokedAt = null;
      state.session.lastSeenAt = hoursAgo(6);
      await expect(service().validateSession(5, 9, role)).rejects.toThrow("Session expired due to inactivity");
      expect(state.session.revokedAt).not.toBeNull();
    }
  });

  it("keeps an active admin signed in", async () => {
    state.session.lastSeenAt = hoursAgo(0.1);
    await expect(service().validateSession(5, 9, "admin")).resolves.toBeDefined();
  });

  it("still ends every session at its absolute expiry or when revoked", async () => {
    state.session.expiresAt = hoursAgo(1);
    await expect(service().validateSession(5, 9, "user")).rejects.toBeInstanceOf(UnauthorizedException);
    state.session.expiresAt = new Date(Date.now() + 86_400_000).toISOString();
    state.session.revokedAt = hoursAgo(1);
    await expect(service().validateSession(5, 9, "user")).rejects.toThrow("Session has been revoked");
  });
});

describe("JwtAuthGuard", () => {
  it("applies the timeout by the account's current role, not the role in the token", async () => {
    const { JwtAuthGuard } = await import("./jwt-auth.guard");
    const seen: Array<string | null | undefined> = [];
    const guard = new JwtAuthGuard(
      // A token issued while the account was still a member.
      { verifyAsync: async () => ({ sub: 9, sessionId: 5, role: "user" }) } as any,
      {
        getAuthenticatedUser: async () => ({ id: 9, email: "a@b.c", role: "admin", adminRole: "Editor", accountStatus: "active" }),
        validateSession: async (_session: number, _user: number, role?: string | null) => { seen.push(role); },
      } as any,
    );
    const request: Row = { headers: { authorization: "Bearer token" }, cookies: {} };
    await guard.canActivate({ switchToHttp: () => ({ getRequest: () => request }) } as any);
    expect(seen).toEqual(["admin"]);
    expect(request.user.role).toBe("admin");
  });
});
