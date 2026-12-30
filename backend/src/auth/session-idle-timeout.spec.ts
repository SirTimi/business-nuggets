import { UnauthorizedException } from "@nestjs/common";
import { SessionsService } from "./sessions.service";

type Row = Record<string, any>;

const state = { session: {} as Row, sessionTimeoutMinutes: 30 };

jest.mock("../prisma/db", () => ({
  db: {
    orm: {
      public: {
        AppSettings: { all: async () => [{ sessionTimeoutMinutes: state.sessionTimeoutMinutes }] },
        UserSession: {
          where: () => ({
            first: async () => state.session,
            update: async (data: Row) => Object.assign(state.session, data),
          }),
        },
      },
    },
  },
}));

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const service = () => new SessionsService({} as any);

beforeEach(() => {
  state.sessionTimeoutMinutes = 30;
  state.session = {
    id: 5, userId: 9, revokedAt: null,
    lastSeenAt: hoursAgo(6),
    expiresAt: new Date(Date.now() + 3 * 86_400_000).toISOString(),
  };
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
