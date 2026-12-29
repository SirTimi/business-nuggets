import { ConflictException, UnauthorizedException } from "@nestjs/common";
import * as bcrypt from "bcrypt";
import { AuthService } from "./auth.service";
import { RolesAccessService } from "../roles-access/roles-access.service";

type Row = Record<string, any>;

const state = { twoFactorAdmins: false, users: [] as Row[] };

jest.mock("../prisma/db", () => {
  const plan = { build: () => ({}) };
  return {
    db: {
      raw: { sql: () => ({ affectedCount: () => plan, returnsRow: () => plan }) },
      runtime: () => ({ execute: async () => ({ affectedRows: 0 }), query: async () => [] }),
      orm: {
        public: {
          AppSettings: { all: async () => [{ twoFactorAdmins: state.twoFactorAdmins }] },
          User: { all: async () => state.users },
        },
      },
    },
  };
});

const password = "password123";
const passwordHash = bcrypt.hashSync(password, 4);
const account = (overrides: Row): Row => ({
  id: 1, name: "Ada", email: "ada@example.com", passwordHash, role: "user", adminRole: null,
  accountStatus: "active", twoFactorEnabled: false, twoFactorSecret: null, twoFactorRecoveryCodes: [], createdAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

function build(user: Row | null) {
  const users = {
    findByEmail: jest.fn(async () => user),
    createUser: jest.fn(async (name: string, email: string, hash: string) => account({ id: 9, name, email, passwordHash: hash })),
    markLastLogin: jest.fn(async () => undefined),
  };
  const jwt = { signAsync: jest.fn(async () => "signed-token") };
  const sessions = { createSession: jest.fn(async () => ({ id: 77 })) };
  const twoFactor = { verifyCode: jest.fn(async (_id: number, code: string) => code === "123456"), verifyRecoveryCode: jest.fn(async () => false) };
  const email = { sendWelcomeEmail: jest.fn(async () => undefined) };
  const service = new AuthService(users as any, jwt as any, sessions as any, twoFactor as any, email as any);
  return { service, users, twoFactor, sessions };
}

const previousSecret = process.env.JWT_SECRET;
beforeAll(() => {
  process.env.JWT_SECRET = "test-secret";
});
afterAll(() => {
  if (previousSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = previousSecret;
});
beforeEach(() => {
  state.twoFactorAdmins = false;
});

describe("registration stores emails the way login looks them up", () => {
  it("saves a mixed-case address in lower case", async () => {
    const { service, users } = build(null);
    const result = await service.register({ name: "Timi", email: "  Timi@Example.COM ", password }, {});
    expect(users.findByEmail).toHaveBeenCalledWith("timi@example.com");
    expect(users.createUser).toHaveBeenCalledWith("Timi", "timi@example.com", expect.any(String));
    expect(result.user.email).toBe("timi@example.com");
  });

  it("refuses an address that already exists in another case", async () => {
    const { service, users } = build(account({ email: "Timi@Example.com" }));
    await expect(service.register({ name: "Timi", email: "timi@example.com", password }, {})).rejects.toBeInstanceOf(ConflictException);
    expect(users.createUser).not.toHaveBeenCalled();
  });
});

describe("an admin who enrolled 2FA is always challenged", () => {
  const enrolled = account({ role: "admin", adminRole: "support", twoFactorEnabled: true, twoFactorSecret: "v1:secret" });

  it("asks for a code even when the site-wide requirement is off", async () => {
    const { service, sessions } = build(enrolled);
    await expect(service.login(enrolled.email, password, {})).rejects.toThrow("Two-factor authentication code or recovery code required");
    await expect(service.login(enrolled.email, password, {}, "000000")).rejects.toBeInstanceOf(UnauthorizedException);
    expect(sessions.createSession).not.toHaveBeenCalled();
  });

  it("signs in with a valid code", async () => {
    const { service, twoFactor } = build(enrolled);
    const result = await service.login(enrolled.email, password, {}, "123456");
    expect(twoFactor.verifyCode).toHaveBeenCalledWith(enrolled.id, "123456");
    expect(result).toMatchObject({ token: "signed-token" });
  });

  it("leaves admins without 2FA and ordinary members unchallenged while the requirement is off", async () => {
    for (const user of [account({ role: "admin", adminRole: "editor" }), account({})]) {
      const { service, twoFactor } = build(user);
      await expect(service.login(user.email, password, {})).resolves.toMatchObject({ token: "signed-token" });
      expect(twoFactor.verifyCode).not.toHaveBeenCalled();
    }
  });

  it("still sends an unenrolled admin to setup when the requirement is on", async () => {
    state.twoFactorAdmins = true;
    const user = account({ role: "admin", adminRole: "editor" });
    await expect(build(user).service.login(user.email, password, {})).resolves.toMatchObject({ requiresTwoFactorSetup: true });
  });
});

describe("Roles & Access never returns 2FA material", () => {
  it("omits the password hash, TOTP secret and recovery-code hashes", async () => {
    state.users = [account({ role: "owner", twoFactorEnabled: true, twoFactorSecret: "v1:secret", twoFactorRecoveryCodes: ["hash-one"] })];
    const { admins } = await new RolesAccessService().getAdminTeam();
    expect(admins).toHaveLength(1);
    expect(admins[0]).toMatchObject({ email: "ada@example.com", twoFactorEnabled: true, adminRole: "super-admin" });
    for (const field of ["passwordHash", "twoFactorSecret", "twoFactorRecoveryCodes"]) expect(admins[0]).not.toHaveProperty(field);
  });
});
