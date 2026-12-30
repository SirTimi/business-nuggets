import { ValidationPipe } from "@nestjs/common";

import { CreateAdminDto, PromoteUserDto, UpdateAdminDto, UpdateRolePermissionDto } from "./dto/roles-access.dto";

/* The same pipe settings as main.ts. */
const pipe = new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true });
const check = (type: new () => object, body: unknown) => pipe.transform(body, { type: "body", metatype: type });
const refused = async (type: new () => object, body: unknown) => {
  await expect(check(type, body)).rejects.toMatchObject({ status: 400 });
};

describe("Roles & Access request bodies", () => {
  it("accepts what the admin page sends", async () => {
    await expect(check(UpdateRolePermissionDto, { role: "editor", permission: "billing", enabled: true })).resolves.toMatchObject({ enabled: true });
    await expect(check(PromoteUserDto, { adminRole: "support" })).resolves.toMatchObject({ adminRole: "support" });
    await expect(check(UpdateAdminDto, { adminRole: "moderator", accountStatus: "suspended" })).resolves.toBeDefined();
    await expect(check(UpdateAdminDto, { accountStatus: "active" })).resolves.toBeDefined();
    await expect(check(CreateAdminDto, { name: "Ada", email: "ada@example.com", password: "long-enough-1", adminRole: "editor" })).resolves.toBeDefined();
  });

  it("refuses a permission switch that is not a real true or false", async () => {
    // The text "false" is truthy in JavaScript: it must not turn a permission on.
    await refused(UpdateRolePermissionDto, { role: "editor", permission: "billing", enabled: "false" });
    await refused(UpdateRolePermissionDto, { role: "editor", permission: "billing", enabled: 1 });
    await refused(UpdateRolePermissionDto, { role: "editor", permission: "billing" });
  });

  it("refuses unknown roles, permissions and statuses", async () => {
    await refused(UpdateRolePermissionDto, { role: "owner", permission: "billing", enabled: true });
    await refused(UpdateRolePermissionDto, { role: "editor", permission: "everything", enabled: true });
    await refused(PromoteUserDto, { adminRole: "owner" });
    await refused(PromoteUserDto, { adminRole: ["editor"] });
    await refused(PromoteUserDto, {});
    await refused(UpdateAdminDto, { accountStatus: "deleted" });
    await refused(UpdateAdminDto, { adminRole: "root" });
  });

  it("refuses fields that are not part of the request", async () => {
    // For example an attempt to set the account type or membership directly.
    await refused(UpdateAdminDto, { accountStatus: "active", role: "owner" });
    await refused(PromoteUserDto, { adminRole: "editor", membershipTier: "premium" });
    await refused(CreateAdminDto, { name: "Ada", email: "ada@example.com", password: "long-enough-1", adminRole: "editor", role: "owner" });
  });

  it("refuses a new admin with a bad email, a short password or no name", async () => {
    const good = { name: "Ada", email: "ada@example.com", password: "long-enough-1", adminRole: "editor" };
    await refused(CreateAdminDto, { ...good, email: "not-an-email" });
    await refused(CreateAdminDto, { ...good, password: "short" });
    await refused(CreateAdminDto, { ...good, password: "x".repeat(129) });
    await refused(CreateAdminDto, { ...good, name: "" });
    await refused(CreateAdminDto, { ...good, adminRole: "owner" });
  });
});
