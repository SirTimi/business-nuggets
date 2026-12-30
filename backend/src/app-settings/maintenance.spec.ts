import { ServiceUnavailableException } from "@nestjs/common";

import { MaintenanceGuard } from "./maintenance.guard";
import { openDuringMaintenance } from "./maintenance";

type Row = Record<string, any>;

const state = { users: {} as Record<number, Row>, userLookups: 0 };

jest.mock("../prisma/db", () => ({
  db: {
    orm: {
      public: {
        User: {
          where: ({ id }: { id: number }) => ({
            first: async () => { state.userLookups += 1; return state.users[id] ?? null; },
          }),
        },
      },
    },
  },
}));

describe("routes that stay open during maintenance", () => {
  it.each([
    ["POST", "/auth/login"],
    ["POST", "/auth/2fa/verify"],
    ["GET", "/settings/public"],
    ["GET", "/settings/branding"],
    ["GET", "/settings/site-pages"],
    ["POST", "/payments/webhook"],
    ["GET", "/callback/paystack"],
    ["GET", "/payments/verify/BN-REF-123"],
    ["GET", "/admin/nuggets"],
    ["PATCH", "/admin/settings/maintenance"],
    ["POST", "/admin-imports/topics"],
    ["GET", "/r2-images/cover"],
    ["GET", "/health/email"],
    ["GET", "/"],
    ["OPTIONS", "/nuggets"],
    ["GET", "/Settings/Public/"],
    ["GET", "/settings/public?x=1"],
  ])("%s %s", (method, path) => {
    expect(openDuringMaintenance(method, path)).toBe(true);
  });
});

describe("routes that close during maintenance", () => {
  it.each([
    ["GET", "/nuggets"],
    ["GET", "/nuggets/some-slug"],
    ["GET", "/users/me"],
    ["POST", "/payments/initialize"],
    ["GET", "/payments/plans"],
    ["GET", "/payments/webhook"],
    ["POST", "/payments/verify/BN-REF-123"],
    ["GET", "/payments/verify"],
    ["POST", "/topups/orders"],
    ["GET", "/topics/catalog"],
    ["GET", "/discovery/popular"],
    ["POST", "/comments"],
    // A name that only starts like an open one is not open.
    ["GET", "/authors"],
    ["GET", "/administrator"],
    ["GET", "/settingsx"],
  ])("%s %s", (method, path) => {
    expect(openDuringMaintenance(method, path)).toBe(false);
  });
});

describe("MaintenanceGuard", () => {
  const settings = { on: true, checks: 0 };
  const headers: Row = {};

  const guard = () =>
    new MaintenanceGuard(
      { isMaintenanceMode: async () => { settings.checks += 1; return settings.on; } } as any,
      {
        verifyAsync: async (token: string) => {
          if (!token.startsWith("valid-")) throw new Error("bad token");
          return { sub: Number(token.slice("valid-".length)) };
        },
      } as any,
    );

  const request = (method: string, path: string, token?: string) =>
    ({
      getType: () => "http",
      switchToHttp: () => ({
        getRequest: () => ({ method, path, headers: token ? { authorization: `Bearer ${token}` } : {} }),
        getResponse: () => ({ setHeader: (name: string, value: string) => { headers[name] = value; } }),
      }),
    }) as any;

  beforeEach(() => {
    settings.on = true;
    settings.checks = 0;
    state.userLookups = 0;
    state.users = {
      1: { id: 1, role: "user" },
      2: { id: 2, role: "admin" },
      3: { id: 3, role: "owner" },
    };
    for (const key of Object.keys(headers)) delete headers[key];
  });

  it("lets everything through when maintenance mode is off, without looking anyone up", async () => {
    settings.on = false;
    await expect(guard().canActivate(request("GET", "/nuggets"))).resolves.toBe(true);
    await expect(guard().canActivate(request("GET", "/users/me", "valid-1"))).resolves.toBe(true);
    expect(state.userLookups).toBe(0);
  });

  it("answers 503 to a visitor, with the reason and when to try again", async () => {
    const attempt = guard().canActivate(request("GET", "/nuggets"));
    await expect(attempt).rejects.toBeInstanceOf(ServiceUnavailableException);
    const body = await attempt.catch((error) => error.getResponse());
    expect(body).toMatchObject({ statusCode: 503, maintenance: true });
    expect(body.message).toMatch(/maintenance/i);
    expect(headers["Retry-After"]).toBe("600");
  });

  it("answers 503 to a signed-in member", async () => {
    await expect(guard().canActivate(request("GET", "/users/me", "valid-1"))).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(guard().canActivate(request("POST", "/payments/initialize", "valid-1"))).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it("lets an admin and an owner use the whole API", async () => {
    await expect(guard().canActivate(request("GET", "/nuggets", "valid-2"))).resolves.toBe(true);
    await expect(guard().canActivate(request("GET", "/users/me", "valid-3"))).resolves.toBe(true);
  });

  it("goes by the account's role now, not by what a token claims", async () => {
    // Demoted since the token was issued.
    state.users[2].role = "user";
    await expect(guard().canActivate(request("GET", "/nuggets", "valid-2"))).rejects.toBeInstanceOf(ServiceUnavailableException);
    // Forged, expired or for a deleted account.
    await expect(guard().canActivate(request("GET", "/nuggets", "forged"))).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(guard().canActivate(request("GET", "/nuggets", "valid-99"))).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it("keeps sign-in, public settings and Paystack's webhook open to everyone", async () => {
    await expect(guard().canActivate(request("POST", "/auth/login"))).resolves.toBe(true);
    await expect(guard().canActivate(request("GET", "/settings/public"))).resolves.toBe(true);
    await expect(guard().canActivate(request("POST", "/payments/webhook"))).resolves.toBe(true);
    expect(state.userLookups).toBe(0);
  });
});

describe("the maintenance setting", () => {
  it("is read from the database at most once every 15 seconds, and updates at once when switched", async () => {
    jest.resetModules();
    const reads = { count: 0, rows: [{ id: 1, maintenanceMode: false }] as Row[], fail: false };
    jest.doMock("../prisma/db", () => ({
      db: {
        orm: {
          public: {
            AppSettings: {
              all: async () => { reads.count += 1; if (reads.fail) throw new Error("database down"); return reads.rows; },
              where: () => ({ update: async (data: Row) => Object.assign(reads.rows[0], data) }),
            },
          },
        },
      },
    }));
    const { AppSettingsService } = await import("./app-settings.service");
    const service = new AppSettingsService();

    jest.useFakeTimers().setSystemTime(new Date("2026-12-30T12:00:00Z"));
    try {
      expect(await service.isMaintenanceMode()).toBe(false);
      expect(await service.isMaintenanceMode()).toBe(false);
      expect(reads.count).toBe(1);

      // Switched on from the admin panel: no wait.
      const before = reads.count;
      await service.setMaintenanceMode(true);
      expect(await service.isMaintenanceMode()).toBe(true);
      expect(reads.count).toBe(before + 1); // the setter's own read; none for the check

      // Changed by another copy of the API: picked up after 15 seconds.
      reads.rows[0].maintenanceMode = false;
      jest.advanceTimersByTime(10_000);
      expect(await service.isMaintenanceMode()).toBe(true);
      jest.advanceTimersByTime(6_000);
      expect(await service.isMaintenanceMode()).toBe(false);

      // If the database cannot be read, the last known answer stands.
      reads.fail = true;
      jest.advanceTimersByTime(20_000);
      expect(await service.isMaintenanceMode()).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });
});
