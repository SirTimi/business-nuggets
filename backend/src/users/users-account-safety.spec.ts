import { ConflictException, ForbiddenException } from "@nestjs/common";
import { UsersService } from "./users.service";

type Row = Record<string, any>;

const state = { users: [] as Row[] };

jest.mock("../prisma/db", () => {
  type Plan = { statement: string; args: unknown[] };
  function sql(strings: TemplateStringsArray, ...args: unknown[]) {
    const statement = strings.join("?");
    return { returnsRow: () => ({ build: (): Plan => ({ statement, args }) }) };
  }
  const where = (filter: Row) => {
    const matches = () => state.users.filter(row => Object.entries(filter).every(([key, value]) => row[key] === value));
    return {
      first: async () => matches()[0] ?? null,
      update: async (data: Row) => {
        const row = matches()[0];
        if (row) Object.assign(row, data);
        return row ?? null;
      },
    };
  };
  return {
    db: {
      raw: { sql },
      runtime: () => ({
        query: async (plan: Plan) =>
          plan.statement.includes('lower("email")')
            ? state.users.filter(row => row.email.toLowerCase() === plan.args[0]).sort((a, b) => a.id - b.id).slice(0, 1).map(row => ({ id: row.id }))
            : [],
      }),
      orm: { public: { User: { where } } },
    },
  };
});

const support = { role: "admin", adminRole: "support" };
const superAdmin = { role: "admin", adminRole: "super-admin" };
const owner = { role: "owner", adminRole: "super-admin" };

beforeEach(() => {
  state.users = [
    { id: 1, name: "Owner", email: "owner@example.com", role: "owner", adminRole: null, accountStatus: "active" },
    { id: 2, name: "Editor", email: "editor@example.com", role: "admin", adminRole: "editor", accountStatus: "active" },
    { id: 3, name: "Member", email: "member@example.com", role: "user", adminRole: null, accountStatus: "active" },
    // Registered before emails were normalised.
    { id: 4, name: "Timi", email: "Timi@Example.com", role: "user", adminRole: null, accountStatus: "active" },
  ];
});

describe("email lookups ignore letter case", () => {
  it("finds an account stored with capitals, however the address is typed", async () => {
    const service = new UsersService();
    expect((await service.findByEmail("timi@example.com"))?.id).toBe(4);
    expect((await service.findByEmail("  TIMI@EXAMPLE.COM "))?.id).toBe(4);
    expect(await service.findByEmail("nobody@example.com")).toBeNull();
  });

  it("stores a profile email in lower case and repairs a legacy one on save", async () => {
    const service = new UsersService();
    await service.updateProfile(4, { name: "Timi", email: "Timi@Example.com" });
    expect(state.users[3].email).toBe("timi@example.com");
    await service.updateProfile(3, { email: " New.Address@Example.COM " });
    expect(state.users[2].email).toBe("new.address@example.com");
  });

  it("refuses an address another member already holds in a different case", async () => {
    await expect(new UsersService().updateProfile(3, { email: "timi@example.com" })).rejects.toBeInstanceOf(ConflictException);
    expect(state.users[2].email).toBe("member@example.com");
  });
});

describe("admin accounts cannot be taken over from Users", () => {
  it("never lets anyone change the owner's email or status there", async () => {
    for (const actor of [support, superAdmin, owner]) {
      await expect(new UsersService().updateUserForAdmin(1, { email: "attacker@example.com" }, actor)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(new UsersService().updateUserForAdmin(1, { accountStatus: "suspended" }, actor)).rejects.toBeInstanceOf(ForbiddenException);
    }
    expect(state.users[0]).toMatchObject({ email: "owner@example.com", accountStatus: "active" });
  });

  it("lets only a Super Admin change another admin", async () => {
    await expect(new UsersService().updateUserForAdmin(2, { email: "attacker@example.com" }, support)).rejects.toBeInstanceOf(ForbiddenException);
    expect(state.users[1].email).toBe("editor@example.com");
    await new UsersService().updateUserForAdmin(2, { name: "Senior Editor" }, superAdmin);
    expect(state.users[1].name).toBe("Senior Editor");
  });

  it("still lets Support manage ordinary members, with the email stored in lower case", async () => {
    const updated = await new UsersService().updateUserForAdmin(3, { email: "Member.New@Example.com", accountStatus: "suspended" }, support);
    expect(updated).toMatchObject({ email: "member.new@example.com", accountStatus: "suspended" });
    expect(updated).not.toHaveProperty("passwordHash");
  });
});
